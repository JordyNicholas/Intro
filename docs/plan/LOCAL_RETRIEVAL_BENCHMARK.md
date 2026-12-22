# Local retrieval benchmark

This documents the initial and corrected ranking comparisons for [AI engineering plan, Step 4](./AI_ENGINEERING_PLAN.md). It runs on fictional English and Brazilian Portuguese profiles, using the same versioned evidence and exact job quote contracts for each arm. It does not compare generated documents or change product behavior.

## Initial design (v1)

Use a maximum of three passages per requirement. Compare three controls: the first three spans in profile order (a fixed-budget control, not a simulation of the whole production pipeline), Intro's existing whole-term/alias selector, and that selector with unused slots filled by multilingual E5-small cosine rank. Preserve every lexical selection in the hybrid arm. One fixture carries the existing JobSpec term “GitHub Actions” alongside its full posting quote; the semantic arm sees the full quote. No model score or ranking result becomes a Fit verdict.

The metrics distinguish gold evidence from role headings, repeated keywords or plausible but unsupported facts. Partial support means relevant evidence with narrower scope, such as staging rather than production ownership. A gap has no positive label; a retrieved passage for that query counts as a candidate to inspect, not a successful match. This is a small diagnostic set, not a latency budget, a claim-washing test, or acceptance of a new default.

## First run (historical diagnostic)

December 7, 2026, Linux x86-64, Python 3.12.16; ONNX Runtime CPU with two intra-op threads. Three synthetic profiles, nine queries, six labeled passages. Rankings use only the current profile's span text. Source IDs, roles and dates stay attached outside the encoder.

| Candidate selector   | Gold passages at up to 3 | Cross-language triage | Partial production match | Candidates on genuine gaps |
| -------------------- | ------------------------ | --------------------- | ------------------------ | -------------------------- |
| Profile-order prefix | 1/6                      | Miss                  | Found staging work       | 3 of 3 gap queries         |
| Existing lexical     | 4/6                      | Miss                  | Miss                     | 0 of 3 gap queries         |
| Lexical + E5 fill    | 5/6                      | Ranked first          | Miss                     | 3 of 3 gap queries         |

Hybrid retained all four lexical hits (SQL, Metabase, Tableau, GitHub Actions), and recovered the Portuguese triage accomplishment for an English query. It still missed the valid staging passage for a production deployment requirement. It also returned unrelated candidates for the Snowflake, SAP, and Kubernetes gaps. These are failure cases for automatic promotion, even if the top-three recall improves.

One observed run: about 767 ms to load tokenizer and model in process, 18–111 ms to encode one profile, and 4.4–7.7 ms p95 for query encoding plus cosine scoring (15 observations per profile, first calls included). Local tokenizer and quantized model totaled 135,390,915 bytes, excluding the runtime. These are not installed Windows or Ubuntu measurements.

**Initial decision:** Keep shipped Fit and Manual unchanged. Use lexical as the release baseline. Revisit semantic ranking only if a candidate-validation step abstains on gaps, retains valid partial support, and improves actual documents within installed-app budgets. A vector database is not needed for this comparison.

## Corrected comparison against current Fit

December 22, 2026, at main `f98114c2657bc851501913db8ce3f53acb57ee25`, local CPU with the same pinned tokenizer/model and Python 3.12. The original diagnostic counted only `evidenced` Fit rows and occasionally used a shorter extracted term than E5. The updated comparison keeps both `evidenced` and `weak` passages, preserves their statuses, and gives both rankers the same exact posting quote and the same maximum of three candidates and 3,072 UTF-8 bytes of serialized evidence (ID, revision, owner and full text). It separately reports a bounded production replay using the extracted term when available. All 13 natural queries have open candidate slots. None of the experimental semantic nominations is shown to a user.

The original nine queries are retained. Four new held-out queries cover a cross-language runbook indexing accomplishment with a similar decoy, a known SQL-only partial match, staging deployment versus production ownership, and a genuine Kubernetes administration gap with tutorial-only evidence. Two additional, separately scored attribution foils copy identical text into different roles at one employer and reorder them; stable IDs/revisions identify the labeled original without confusing it with the copy.

| Selector                                                   | Gold passages (9 total) | Gap queries with candidates (4 total) | Candidates on gaps | Non-gold candidates |
| ---------------------------------------------------------- | ----------------------: | ------------------------------------: | -----------------: | ------------------: |
| Current lexical, same quote                                |                       6 |                                     1 |                  2 |                   6 |
| Raw E5 alone                                               |                       6 |                                     4 |                 12 |                  33 |
| Lexical + unrestricted E5 fill                             |                       7 |                                     4 |                 12 |                  32 |
| Lexical + role-owned accomplishment-only E5 fill           |                       9 |                                     4 |                 10 |                  27 |
| Bounded production review replay (no semantic nominations) |                       6 |                                     1 |                  2 |                   6 |

Non-gold means not the labeled proof for this requirement; it does not imply that the text is unusable for every task. Both hybrid variants preserve every lexical passage within the budget. Unrestricted fill adds one gold result and 26 non-gold results, while restricting the semantic additions to role-owned Experience/Leadership bullets adds three gold and 21 non-gold results. The restricted arm recovers triage, staging and runbook indexing, but the runbook decoy ranks ahead of the intended evidence and each true gap still receives suggestions. The SQL-only accomplishment is already a weak Fit hit: embeddings get no credit for it. The attribution foil retains the same original and copied IDs after reordering; every ranker still includes the copy. Text-only ranking cannot determine which role genuinely owns an identical accomplishment.

The current comparator itself exposes a problem: the tutorial-only Kubernetes administration gap gets two weak Fit candidates, and the English staging query also presents an observation of a production deployment as weak evidence. That is an existing lexical review-quality problem, not a newly introduced semantic failure. Weak means review-only, not coverage. The legacy GitHub Actions case changes from weak on the full quote to evidenced on the extracted term; no retrieved passage is lost in the bounded replay.

One run measured about 711 ms model/tokenizer load, 10–100 ms profile encoding, and 2.1–4.5 ms p95 per-query encoding/scoring. Asset size and runtime constraints are unchanged from the historical run; these are not installed-app measurements. No downstream drafting, human sendability, live AI provider, or vector-index performance is established by this isolated benchmark.

**Decision:** Do not enable semantic retrieval by default. The accomplishment-only ablation shows recall potential, but its unsupported nominations on every gap would increase review workload. Strengthen the existing gap/partial evidence rules and evaluate abstention on a separate calibration/holdout set before another semantic adoption decision. Do not add a vector database for this trial. Continue live provider and native export acceptance independently.

## Scoped professional evidence correction

The held-out examples above reproduce a false weak result in English and Brazilian Portuguese. Restricting the cleanup to operational responsibility or production operation requirements avoids treating learner-only, observed-only, or explicitly denied ownership clauses as proof. Real staging work remains partial. Literal affirmative production work, independent work joined to a training or observer clause, training-platform operations, and explicitly requested course/certification evidence remain available. The existing literal receipt and owning source are preserved. This is a narrow deterministic guard, not a general evaluator of professional experience.

Re-running the same pinned E5 worker on the original 13 natural queries after this change:

| Bounded control                       | Gold passages | Non-gold passages | True gaps with candidates |
| ------------------------------------- | ------------: | ----------------: | ------------------------: |
| Lexical before                        |           6/9 |                 6 |                       1/4 |
| Lexical after                         |           6/9 |                 3 |                       0/4 |
| Role-owned hybrid after (not shipped) |           9/9 |                27 |                       4/4 |

The existing staging candidate remains under its original role and the observation-only candidate is gone; tutorial-only production administration is now a gap with zero evidence. The semantic ablation still proposes non-gold candidates on every gap. This does not demonstrate a qualified semantic relevance verifier or change the decision to leave embeddings disabled.

## Reproduce

The default test runs the source and lexical controls without Python, network or weights. To run the semantic arm, provision the following **outside** the app checkout and installer. The worker reads only local assets and fixture input; it makes no network requests.

- Python 3.12 environment with `onnxruntime==1.23.2`, `tokenizers==0.22.1` and `numpy==2.3.5`.
- Quantized [Xenova ONNX conversion](https://huggingface.co/Xenova/multilingual-e5-small/tree/761b726dd34fb83930e26aab4e9ac3899aa1fa78) of [intfloat multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small), revision `761b726dd34fb83930e26aab4e9ac3899aa1fa78`. Download `tokenizer.json` and `onnx/model_quantized.onnx` from that revision and verify:

```text
0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39  tokenizer.json
f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193  onnx/model_quantized.onnx
```

```sh
INTRO_E5_PYTHON=/absolute/path/to/venv/bin/python \
INTRO_E5_MODEL_DIR=/absolute/path/to/model \
bun x vitest --project release-eval --run src/lib/eval/held-out/local-retrieval.eval.ts
```
