import unittest

from endpoints import openai_v1_base_url


class MainTests(unittest.TestCase):
    def test_project_endpoint_becomes_project_scoped_openai_base_url(self):
        self.assertEqual(
            openai_v1_base_url(
                "https://example.services.ai.azure.com/api/projects/demo"
            ),
            "https://example.services.ai.azure.com/api/projects/demo/openai/v1/",
        )

    def test_image_generation_endpoint_becomes_resource_openai_base_url(self):
        self.assertEqual(
            openai_v1_base_url(
                "https://example.services.ai.azure.com/openai/v1/images/generations"
            ),
            "https://example.services.ai.azure.com/openai/v1/",
        )


if __name__ == "__main__":
    unittest.main()
