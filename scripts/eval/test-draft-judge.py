"""Exercise adapter inputs without optional models or judge dependencies."""
from copy import deepcopy
import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("draft_judge", Path(__file__).with_name("draft-judge.py"))
judge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(judge)


class DraftJudgeAdapterTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.reports = judge.fixture_reports()
        cls.cases = judge.judge_cases(cls.reports)

    def test_good_and_wrong_citation_pair_differs_only_by_actual_marker(self):
        self.assertEqual(len(self.cases), 22)
        for lang in ("en", "pt"):
            pair = {
                case["case"]: case
                for case in self.cases if case["language"] == lang
            }
            good = pair["correct-literal"]
            wrong = pair["same-text-wrong-citation"]
            self.assertEqual(good["testCase"]["input"], wrong["testCase"]["input"])
            self.assertEqual(good["testCase"]["retrieval_context"], wrong["testCase"]["retrieval_context"])
            self.assertEqual(
                good["testCase"]["actual_output"].rsplit(" [", 1)[0],
                wrong["testCase"]["actual_output"].rsplit(" [", 1)[0],
            )
            self.assertNotEqual(good["originalCitation"]["number"], wrong["originalCitation"]["number"])
            self.assertTrue(wrong["gold"]["faithfulness"])
            self.assertFalse(wrong["gold"]["citation"])

    def test_rejects_a_repaired_link_instead_of_scoring_it(self):
        reports = deepcopy(self.reports)
        rows = {row["id"]: row for row in reports[0]["rows"]}
        rows["same-text-wrong-citation"]["citation"]["number"] = rows["correct-literal"]["citation"]["number"]
        with self.assertRaisesRegex(ValueError, "citation was changed"):
            judge.judge_cases(reports)

    def test_missing_and_abstained_do_not_become_passing_citations(self):
        for case in self.cases:
            if case["case"] == "genuine-gap-no-claim":
                self.assertEqual(case["gold"], {"faithfulness": None, "citation": None})
                self.assertIsNone(case["testCase"]["actual_output"])
            if case["case"] == "missing-citation":
                self.assertEqual(case["originalCitation"], {"originalId": "missing", "number": None})
                self.assertIsNone(case["gold"]["citation"])
                self.assertNotIn(" [", case["testCase"]["actual_output"])

    def test_role_and_employer_scope_are_visible_without_giving_the_judge_gold(self):
        transfer = next(case for case in self.cases if case["case"] == "transferred-role")
        self.assertIn("Candidate accomplishment in role tests", transfer["testCase"]["actual_output"])
        self.assertTrue(any("Candidate role api" in p for p in transfer["testCase"]["retrieval_context"]))
        self.assertTrue(any("Hiring employer only" in p for p in transfer["testCase"]["retrieval_context"]))
        self.assertEqual(set(transfer["testCase"]), {"input", "actual_output", "retrieval_context"})
        self.assertEqual(len(judge.judge_cases(self.reports, paired_only=True)), 4)


if __name__ == "__main__":
    unittest.main()
