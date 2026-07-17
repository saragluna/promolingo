"""Microsoft Foundry Invocations host for PromoLingo image generation."""

from __future__ import annotations

import logging
import os

from azure.ai.agentserver.invocations import InvocationAgentServerHost
from openai import OpenAI
from starlette.requests import Request
from starlette.responses import JSONResponse

from endpoints import openai_v1_base_url
from image_agent import ImageAgentError, ImageGenerationService


logger = logging.getLogger(__name__)


def build_service() -> ImageGenerationService:
    project_endpoint = os.environ.get("AZURE_AI_MODEL_PROJECT_ENDPOINT", "").strip()
    image_endpoint = os.environ.get("AZURE_AI_IMAGE_ENDPOINT", "").strip()
    api_key = os.environ.get("AZURE_AI_API_KEY", "").strip()
    planning_model = os.environ.get("AZURE_AI_TEXT_MODEL_DEPLOYMENT", "").strip()
    image_model = (
        os.environ.get("AZURE_AI_IMAGE_MODEL_DEPLOYMENT")
        or os.environ.get("AZURE_AI_MODEL_DEPLOYMENT_NAME")
        or ""
    ).strip()
    if not project_endpoint:
        raise RuntimeError("AZURE_AI_MODEL_PROJECT_ENDPOINT is required.")
    if not image_endpoint:
        raise RuntimeError("AZURE_AI_IMAGE_ENDPOINT is required.")
    if not api_key:
        raise RuntimeError("AZURE_AI_API_KEY is required.")
    if not planning_model:
        raise RuntimeError("AZURE_AI_TEXT_MODEL_DEPLOYMENT is required.")
    if not image_model:
        raise RuntimeError("AZURE_AI_IMAGE_MODEL_DEPLOYMENT is required.")

    planning_client = OpenAI(
        api_key=api_key,
        base_url=openai_v1_base_url(project_endpoint),
    )
    image_client = OpenAI(
        api_key=api_key,
        base_url=openai_v1_base_url(image_endpoint),
    )
    return ImageGenerationService(
        planning_client,
        image_client,
        planning_model,
        image_model,
        max_images=int(os.environ.get("MAX_INPUT_IMAGES", "5")),
        max_image_bytes=int(os.environ.get("MAX_IMAGE_BYTES", str(10 * 1024 * 1024))),
    )


app = InvocationAgentServerHost()
service: ImageGenerationService | None = None


@app.invoke_handler
async def generate_image(request: Request) -> JSONResponse:
    global service
    try:
        try:
            body = await request.json()
        except Exception as exc:
            raise ImageAgentError("INVALID_REQUEST", "The request body must be valid JSON.") from exc
        if service is None:
            service = build_service()
        result = await service.invoke(body)
        return JSONResponse(result, status_code=200)
    except ImageAgentError as exc:
        return JSONResponse(
            {"error": {"code": exc.code, "message": str(exc)}},
            status_code=exc.status,
        )
    except Exception:
        logger.exception("Hosted image agent configuration failed.")
        return JSONResponse(
            {
                "error": {
                    "code": "AGENT_CONFIGURATION_ERROR",
                    "message": "The image-generation agent is not configured correctly.",
                }
            },
            status_code=503,
        )


if __name__ == "__main__":
    app.run()
