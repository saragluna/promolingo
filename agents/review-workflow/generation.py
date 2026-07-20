# Image generation step for the workflow: a gpt-image-1 edit call that composes
# a poster from reference images and a prompt.
#
# Authenticates with an Azure OpenAI API key (AZURE_OPENAI_API_KEY), matching the
# image-generation hosted agent; falls back to az login when no key is set.
#
# This mirrors what the image-generation hosted agent does internally, kept as a
# plain workflow step (image generation is a model call, not a chat agent).
from __future__ import annotations

import io
import os

from azure.identity import AzureCliCredential, get_bearer_token_provider
from openai import AzureOpenAI

from review_agent import ImageInput

_COGNITIVE_SCOPE = "https://cognitiveservices.azure.com/.default"
_client: AzureOpenAI | None = None


def _get_client() -> AzureOpenAI:
    global _client
    if _client is None:
        endpoint = os.environ["AZURE_OPENAI_ENDPOINT"]
        api_version = os.environ.get("AZURE_OPENAI_API_VERSION", "2025-04-01-preview")
        api_key = os.environ.get("AZURE_OPENAI_API_KEY", "").strip()
        if api_key:
            _client = AzureOpenAI(
                azure_endpoint=endpoint,
                api_version=api_version,
                api_key=api_key,
            )
        else:
            token_provider = get_bearer_token_provider(AzureCliCredential(), _COGNITIVE_SCOPE)
            _client = AzureOpenAI(
                azure_endpoint=endpoint,
                api_version=api_version,
                azure_ad_token_provider=token_provider,
            )
    return _client


def generate_poster(prompt: str, reference_images: list[ImageInput], size: str, quality: str) -> ImageInput:
    """Generate a poster PNG from reference images and a prompt (gpt-image-1 edit)."""
    import base64

    deployment = os.environ.get("AZURE_OPENAI_IMAGE_DEPLOYMENT", "gpt-image-1")
    files = []
    for index, image in enumerate(reference_images):
        buf = io.BytesIO(image.data)
        buf.name = f"reference-{index + 1}.png" if image.content_type == "image/png" else f"reference-{index + 1}.jpg"
        files.append(buf)

    response = _get_client().images.edit(
        model=deployment,
        image=files,
        prompt=prompt,
        size=size,
        quality=quality,
        n=1,
    )
    b64 = response.data[0].b64_json
    if not b64:
        raise RuntimeError("Image generation returned no image.")
    return ImageInput(data=base64.b64decode(b64), content_type="image/png")
