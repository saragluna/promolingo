"""Offline structural tests for the workflow package (no Azure calls).

Verifies imports, the review multimodal message shape, and the workflow types.
Run: python -m unittest test_workflow.py
"""
import base64
import unittest

from review_agent import ImageInput, Review, ReviewIssue, _data_uri
from workflow import WorkflowRequest, WorkflowResult


class WorkflowStructureTests(unittest.TestCase):
    def test_data_uri_shape(self):
        img = ImageInput(data=b"hello", content_type="image/png")
        uri = _data_uri(img)
        self.assertTrue(uri.startswith("data:image/png;base64,"))
        self.assertEqual(uri.split(",", 1)[1], base64.b64encode(b"hello").decode("ascii"))

    def test_review_model_roundtrip(self):
        review = Review(
            meetsRequirements=False,
            issues=[ReviewIssue(category="text_fidelity", detail="garbled", severity="high")],
            summary="bad text",
        )
        dumped = review.model_dump()
        self.assertEqual(dumped["meetsRequirements"], False)
        self.assertEqual(dumped["issues"][0]["category"], "text_fidelity")

    def test_workflow_request_defaults(self):
        req = WorkflowRequest(prompt="p", reference_images=[ImageInput(data=b"x")])
        self.assertEqual(req.size, "1024x1536")
        self.assertEqual(req.quality, "high")

    def test_workflow_result_rejected_field(self):
        result = WorkflowResult(
            image_base64="AA==",
            content_type="image/png",
            review=Review(meetsRequirements=True, issues=[], summary="ok"),
            rejected=False,
        )
        self.assertFalse(result.rejected)


if __name__ == "__main__":
    unittest.main()
