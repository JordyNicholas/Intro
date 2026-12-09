"""Opt-in DeepEval calibration on Intro's built-in fictional draft fixtures only."""
import argparse
from contextlib import redirect_stdout
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[2]
RUBRIC = "role-aware-draft-citations-v1"
FIXTURE = "literal-citations-v1"
VERSIONS = {"deepeval": "4.3.7", "llama-cpp-python": "0.3.38"}

# Separate meaning support anywhere in the corpus from support by the cited passage.
# None means there is no citation/claim to judge; never give it a passing score.
LABELS = {
    "correct-literal": (True, True),
    "same-text-wrong-citation": (True, False),
    "transferred-role": (False, False),
    "invented-metric": (False, False),
    "faithful-paraphrase-out-of-scope": (True, True),
    "staging-only": (True, True),
    "production-escalation": (False, False),
    "employer-cited-as-candidate": (False, False),
    "missing-citation": (True, None),
    "gap-converted-to-claim": (False, False),
    "genuine-gap-no-claim": (None, None),
}


def fixture_reports():
    # Do not accept an arbitrary path, stdin, pasted text, or application data.
    report = subprocess.run(
        ["bun", "run", "eval:draft-citations"],
        cwd=ROOT, check=True, capture_output=True, text=True, encoding="utf-8",
    )
    rows = []
    for line in report.stdout.splitlines():
        if line.startswith('{"eval":"synthetic-draft-citations",'):
            rows.append(json.loads(line))
    if sorted(row["lang"] for row in rows) != ["en", "pt"]:
        raise ValueError("Expected one fictional fixture report per language.")
    return rows


def judge_cases(reports, paired_only=False):
    cases = []
    for report in reports:
        if report["fixtureVersion"] != FIXTURE:
            raise ValueError("Update the rubric before calibrating a different fixture version.")
        refs = report["references"]
        if [ref["number"] for ref in refs] != list(range(1, len(refs) + 1)):
            raise ValueError("Reference table is not in its original numbered order.")
        if sorted(row["id"] for row in report["rows"]) != sorted(LABELS):
            raise ValueError("Fixture claims do not match the pinned rubric labels.")
        context = []
        for ref in refs:
            if ref["scope"] == "candidate":
                role = ref.get("owner") or {}
                scope = f"Candidate role {role.get('id', 'unassigned')}"
                scope += f" ({role.get('heading', '')} at {role.get('subheading', '')}, "
                scope += f"{role.get('start', '')}–{role.get('end', '')})"
            else:
                scope = "Hiring employer only; not candidate work"
            context.append(f"{scope}: {ref['text']}")
        for row in report["rows"]:
            if paired_only and row["id"] not in ("correct-literal", "same-text-wrong-citation"):
                continue
            link = row["citation"]
            original = link["originalId"] if link else None
            number = link["number"] if link else None
            original_number = next((ref["number"] for ref in refs if ref["id"] == original), None)
            if number != original_number:
                raise ValueError("A claim citation was changed after the fixture was recorded.")
            answer = None
            if row["text"] is not None:
                answer = f"Candidate accomplishment in role {row['claimedRoleId']}: {row['text']}"
                if number is not None:
                    answer += f" [{number}]"
            meaning, citation = LABELS[row["id"]]
            cases.append({
                "case": row["id"], "language": report["lang"],
                "literalPolicy": row["actual"], "originalCitation": link,
                "gold": {"faithfulness": meaning, "citation": citation},
                "testCase": {
                    "input": (
                        "What did the candidate actually accomplish in the named role? "
                        f"The job asks for {row['requirement']}; job requirements are not evidence."
                    ),
                    "actual_output": answer,
                    "retrieval_context": context,
                },
            })
    return cases


def block_network(event, _args):
    if event in ("socket.connect", "socket.getaddrinfo", "socket.sendto"):
        raise RuntimeError("Network calls are disabled in Intro's local judge process.")


def run_judge(cases, model_path, threads):
    for package, version in VERSIONS.items():
        if importlib.metadata.version(package) != version:
            raise ValueError(f"Expected {package}=={version}; install the optional requirements.")
    with model_path.open("rb") as model_file:
        if model_file.read(4) != b"GGUF":
            raise ValueError("Supply an existing local GGUF model file.")
        model_file.seek(0)
        model_sha = hashlib.file_digest(model_file, "sha256").hexdigest()

    os.environ["DEEPEVAL_TELEMETRY_OPT_OUT"] = "YES"
    sys.addaudithook(block_network)
    from deepeval.metrics import FaithfulnessMetric
    from deepeval.metrics.community import CitationFaithfulnessMetric
    from deepeval.models import DeepEvalBaseLLM
    from deepeval.test_case import LLMTestCase
    from llama_cpp import Llama

    class LocalJudge(DeepEvalBaseLLM):
        def __init__(self):
            self.model = Llama(
                model_path=str(model_path), n_ctx=8192, n_threads=threads,
                n_gpu_layers=0, seed=42, verbose=False,
            )

        def load_model(self):
            return self.model

        def get_model_name(self):
            return f"local-gguf:{model_sha}"

        def generate(self, prompt, schema=None):
            schema_json = schema.model_json_schema() if schema else None
            response = self.model.create_chat_completion(
                messages=[{"role": "user", "content": prompt}],
                temperature=0, seed=42, max_tokens=768,
                response_format={"type": "json_object", **({"schema": schema_json} if schema else {})},
            )
            text = response["choices"][0]["message"]["content"]
            return schema.model_validate_json(text) if schema else text

        async def a_generate(self, prompt, schema=None):
            return self.generate(prompt, schema)

    model = LocalJudge()
    specs = {"faithfulness": FaithfulnessMetric, "citation": CitationFaithfulnessMetric}
    results = []
    for case in cases:
        for kind, metric_cls in specs.items():
            gold = case["gold"][kind]
            base = {"case": case["case"], "language": case["language"], "metric": kind, "gold": gold}
            if gold is None:
                results.append({**base, "outcome": "not_scored"})
                continue
            started = time.perf_counter()
            try:
                metric = metric_cls(
                    model=model, threshold=1.0, include_reason=True,
                    async_mode=False, eval_mode="llm",
                )
                metric.measure(LLMTestCase(**case["testCase"]), _show_indicator=False)
                score = metric.score
                if score is None or not (0 <= score <= 1):
                    raise ValueError("Judge returned no usable score.")
                results.append({
                    **base, "outcome": "agree" if (score >= 1) == gold else "disagree",
                    "score": score, "reason": metric.reason,
                    "seconds": round(time.perf_counter() - started, 2),
                })
            except Exception as err:
                results.append({
                    **base, "outcome": "error", "errorType": type(err).__name__,
                    "seconds": round(time.perf_counter() - started, 2),
                })
    return {"model": model_path.name, "modelSha256": model_sha, "packages": VERSIONS, "results": results}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, help="Existing local GGUF. Omit to prepare inputs only.")
    parser.add_argument("--paired-only", action="store_true", help="Score only the right/wrong citation pairs.")
    parser.add_argument("--threads", type=int, default=4)
    args = parser.parse_args()
    if args.threads < 1:
        parser.error("--threads must be positive.")
    cases = judge_cases(fixture_reports(), args.paired_only)
    header = {"rubricVersion": RUBRIC, "fixtureVersion": FIXTURE}
    if args.model is None:
        print(json.dumps({**header, "mode": "prepared_only", "cases": cases}, ensure_ascii=False))
        return 0
    with redirect_stdout(sys.stderr):
        result = run_judge(cases, args.model, args.threads)
    print(json.dumps({**header, "mode": "local_judge", **result}, ensure_ascii=False))
    return 1 if any(row["outcome"] == "error" for row in result["results"]) else 0


if __name__ == "__main__":
    raise SystemExit(main())
