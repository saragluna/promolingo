# The Microsoft Agent Framework workflow: generate -> review.
#
# A functional @workflow that orchestrates the two model-facing steps:
#   1. generate a poster (gpt-image-1),
#   2. review it with the vision review agent,
# then reports the generated image, the structured verdict, and whether the
# poster was rejected (failed review).
from __future__ import annotations

import base64
from dataclasses import dataclass

from agent_framework import workflow

from generation import generate_poster
from review_agent import ImageInput, Review, create_review_agent, review_generated_image


@dataclass
class WorkflowRequest:
    prompt: str
    reference_images: list[ImageInput]
    size: str = "1024x1536"
    quality: str = "high"


@dataclass
class WorkflowResult:
    image_base64: str
    content_type: str
    review: Review
    rejected: bool


# One shared review agent instance for the process.
_review_agent = None


def _get_review_agent():
    global _review_agent
    if _review_agent is None:
        _review_agent = create_review_agent()
    return _review_agent


@workflow
async def poster_review_workflow(request: WorkflowRequest) -> WorkflowResult:
    """Generate a poster, then review it and decide whether it is rejected."""
    generated = generate_poster(
        request.prompt, request.reference_images, request.size, request.quality
    )

    verdict = await review_generated_image(
        _get_review_agent(),
        request.prompt,
        request.reference_images,
        generated,
    )

    # "Rejected" == the review agent judged the poster as not meeting requirements.
    rejected = verdict.meetsRequirements is False

    return WorkflowResult(
        image_base64=base64.b64encode(generated.data).decode("ascii"),
        content_type=generated.content_type,
        review=verdict,
        rejected=rejected,
    )


async def run_workflow(request: WorkflowRequest) -> WorkflowResult:
    """Convenience wrapper that runs the workflow and returns its single output."""
    events = await poster_review_workflow.run(request)
    return events.get_outputs()[0]
