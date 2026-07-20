"""Offline structural tests for the workflow package (no Azure calls).

Verifies imports, the review multimodal message shape, and the workflow types.
Run: python -m unittest test_workflow.py
"""
import base64
import unittest

from review_agent import ComplianceIssue, ImageInput, Review, _data_uri
from workflow import MAX_ATTEMPTS, WorkflowRequest, WorkflowResult, _revised_prompt


class WorkflowStructureTests(unittest.TestCase):
    def test_data_uri_shape(self):
        img = ImageInput(data=b"hello", content_type="image/png")
        uri = _data_uri(img)
        self.assertTrue(uri.startswith("data:image/png;base64,"))
        self.assertEqual(uri.split(",", 1)[1], base64.b64encode(b"hello").decode("ascii"))

    def test_review_model_roundtrip(self):
        review = Review(
            compliant=False,
            issues=[ComplianceIssue(category="religion", detail="misuses sacred symbol", severity="high")],
            revision_hint="Avoid religious symbols; use neutral motifs.",
        )
        dumped = review.model_dump()
        self.assertEqual(dumped["compliant"], False)
        self.assertEqual(dumped["issues"][0]["category"], "religion")
        self.assertEqual(dumped["revision_hint"], "Avoid religious symbols; use neutral motifs.")

    def test_workflow_request_defaults(self):
        req = WorkflowRequest(prompt="p", reference_images=[ImageInput(data=b"x")])
        self.assertEqual(req.size, "1024x1536")
        self.assertEqual(req.quality, "high")
        self.assertIsNone(req.language)

    def test_workflow_result_fields(self):
        issue = ComplianceIssue(category="religion", detail="uses a sacred figure", severity="high")
        result = WorkflowResult(
            image_base64="AA==",
            content_type="image/png",
            review=Review(compliant=True, issues=[], revision_hint=""),
            attempts=2,
            regenerated=True,
            compliant=True,
            flagged_issues=[issue],
        )
        self.assertTrue(result.compliant)
        self.assertTrue(result.regenerated)
        self.assertEqual(result.attempts, 2)
        self.assertEqual(result.flagged_issues[0].category, "religion")

    def test_max_attempts_is_three(self):
        self.assertEqual(MAX_ATTEMPTS, 3)

    def test_revised_prompt_includes_hint(self):
        verdict = Review(
            compliant=False,
            issues=[ComplianceIssue(category="ethnicity", detail="stereotype", severity="high")],
            revision_hint="Depict people respectfully and inclusively.",
        )
        revised = _revised_prompt("Make a poster", verdict)
        self.assertIn("Make a poster", revised)
        self.assertIn("Depict people respectfully and inclusively.", revised)
        self.assertIn("COMPLIANCE REQUIREMENT", revised)

    def test_revised_prompt_falls_back_without_hint(self):
        verdict = Review(compliant=False, issues=[], revision_hint="")
        revised = _revised_prompt("Make a poster", verdict)
        self.assertIn("Make a poster", revised)
        self.assertIn("inclusive", revised.lower())


if __name__ == "__main__":
    unittest.main()
