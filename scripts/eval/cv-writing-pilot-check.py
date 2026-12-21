"""Replay synthetic CV outputs against case-specific fact checks, not a production validator."""

import json
import re
from pathlib import Path


FIXTURES = Path(__file__).with_name("fixtures")
ARMS = {"canonical", "unguided", "harvard-guided", "oxford-guided"}


def check(case, bullets):
    expected = case["evidence"]
    actual = {bullet["evidenceId"]: bullet for bullet in bullets}
    if len(bullets) != len(expected) or actual.keys() != expected.keys():
        raise ValueError("Evidence membership changed")
    gaps = []
    for key, rules in expected.items():
        bullet = actual[key]
        text = bullet["text"].casefold()
        if bullet["roleId"] != rules["roleId"]:
            gaps.append(f"{key}: role")
        if not 0 < len(text.split()) <= 26:
            gaps.append(f"{key}: length")
        for phrase in [*rules["phrases"], *rules["quantities"]]:
            if not re.search(r"(?<!\w)" + re.escape(phrase.casefold()) + r"(?!\w)", text):
                gaps.append(f"{key}: {phrase}")
        for term in case["unsupported"]:
            if re.search(r"(?<!\w)" + re.escape(term.casefold()) + r"(?!\w)", text):
                gaps.append(f"{key}: unsupported {term}")
    return gaps


def main():
    cases = json.loads((FIXTURES / "cv-writing-pilot-observed.v1.json").read_text())
    for case in cases:
        outputs = case["outputs"]
        if {row["arm"] for row in outputs} != ARMS:
            raise ValueError("Control or generated arm is missing")
        for row in outputs:
            problems = check(case, row["bullets"])
            if problems != row["expectedIssues"]:
                raise ValueError(f"{case['id']} {row['arm']}: {problems!r}")
            print(f"{case['id']} {row['arm']}: {', '.join(problems) if problems else 'pass'}")

    checklist = cases[0]
    original = next(row["bullets"] for row in checklist["outputs"] if row["arm"] == "canonical")
    for change, issue in (
        ({"roleId": "role-quality"}, "ev-release: role"),
        ({"text": original[0]["text"].replace("minutes", "seconds")}, "ev-release: 18 to 7 minutes"),
    ):
        updated = [{**original[0], **change}, original[1]]
        if check(checklist, updated) != [issue]:
            raise ValueError("Wrong role or unit escaped the replay check")

    # The original observed omission must be detectable even with unchanged IDs,
    # numbers and units. A word that merely contains the scope token isn't enough.
    stress = cases[1]
    baseline = next(row["bullets"] for row in stress["outputs"] if row["arm"] == "canonical")
    for text in ("release sandbox", "test sandboxing"):
        changed = [{**b, "text": b["text"].replace("test sandbox", text)} for b in baseline]
        if check(stress, changed) != ["ev-release: test sandbox"]:
            raise ValueError("Lost or near-match scope escaped the replay check")


if __name__ == "__main__":
    main()
