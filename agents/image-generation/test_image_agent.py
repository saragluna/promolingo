import asyncio
import base64
import unittest
from types import SimpleNamespace

from image_agent import ImageAgentError, ImageGenerationService, decode_images


PNG = base64.b64encode(b"small-png").decode("ascii")


class FakeImages:
    def __init__(self):
        self.request = None

    def generate(self, **request):
        self.request = request
        return SimpleNamespace(data=[SimpleNamespace(b64_json="generated-image")])


class FakeResponses:
    def __init__(self):
        self.request = None

    def create(self, **request):
        self.request = request
        return SimpleNamespace(output_text="A polished multilingual sushi poster")


class ImageAgentTests(unittest.TestCase):
    def test_invocation_plans_prompt_then_calls_image_generation(self):
        images = FakeImages()
        responses = FakeResponses()
        service = ImageGenerationService(
            SimpleNamespace(responses=responses),
            SimpleNamespace(images=images),
            "gpt-5.6-sol",
            "gpt-image-2",
        )

        result = asyncio.run(
            service.invoke(
                {
                    "prompt": "Create a modern restaurant poster",
                    "images": [
                        {
                            "filename": "restaurant.png",
                            "contentType": "image/png",
                            "data": PNG,
                        }
                    ],
                    "size": "1024x1536",
                    "quality": "high",
                }
            )
        )

        self.assertEqual(result["image"]["data"], "generated-image")
        self.assertEqual(result["planningModel"], "gpt-5.6-sol")
        self.assertEqual(images.request["model"], "gpt-image-2")
        self.assertEqual(images.request["prompt"], "A polished multilingual sushi poster")
        self.assertNotIn("response_format", images.request)
        self.assertEqual(images.request["output_format"], "png")
        self.assertEqual(responses.request["model"], "gpt-5.6-sol")
        planning_content = responses.request["input"][0]["content"]
        self.assertIn("Create a modern restaurant poster", planning_content[0]["text"])
        self.assertTrue(planning_content[1]["image_url"].startswith("data:image/png;base64,"))

    def test_rejects_invalid_base64(self):
        with self.assertRaisesRegex(ImageAgentError, "invalid base64"):
            decode_images(
                [{"filename": "bad.png", "contentType": "image/png", "data": "%%%"}]
            )

    def test_rejects_too_many_images(self):
        image = {"filename": "a.png", "contentType": "image/png", "data": PNG}
        with self.assertRaisesRegex(ImageAgentError, "At most 5"):
            decode_images([image] * 6)

    def test_normalizes_upstream_failures(self):
        class FailingImages:
            def generate(self, **_request):
                raise RuntimeError("secret upstream detail")

        service = ImageGenerationService(
            SimpleNamespace(responses=FakeResponses()),
            SimpleNamespace(images=FailingImages()),
            "gpt-5.6-sol",
            "gpt-image-2",
        )
        with self.assertRaises(ImageAgentError) as raised:
            asyncio.run(
                service.invoke(
                    {
                        "prompt": "Create a poster",
                        "images": [
                            {"filename": "a.png", "contentType": "image/png", "data": PNG}
                        ],
                    }
                )
            )

        self.assertEqual(raised.exception.status, 502)
        self.assertNotIn("secret", str(raised.exception))

    def test_normalizes_prompt_planning_failures(self):
        class FailingResponses:
            def create(self, **_request):
                raise RuntimeError("secret upstream detail")

        service = ImageGenerationService(
            SimpleNamespace(responses=FailingResponses()),
            SimpleNamespace(images=FakeImages()),
            "gpt-5.6-sol",
            "gpt-image-2",
        )
        with self.assertRaises(ImageAgentError) as raised:
            asyncio.run(
                service.invoke(
                    {
                        "prompt": "Create a poster",
                        "images": [
                            {"filename": "a.png", "contentType": "image/png", "data": PNG}
                        ],
                    }
                )
            )

        self.assertEqual(raised.exception.code, "PROMPT_PLANNING_FAILED")
        self.assertNotIn("secret", str(raised.exception))


if __name__ == "__main__":
    unittest.main()
