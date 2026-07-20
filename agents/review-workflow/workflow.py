# The Microsoft Agent Framework workflow: generate -> compliance review -> regenerate.
#
# A functional @workflow that orchestrates the two model-facing steps:
#   1. generate a poster (gpt-image-1),
#   2. review it for compliance with the vision review agent.
# When the review agent flags a compliance problem (ethnicity, religion, or
# diversity & inclusion), the workflow feeds a revision hint back into the prompt
# and regenerates, up to MAX_ATTEMPTS times. It reports the final image, the
# structured verdict, how many attempts ran, and whether a regeneration happened.
from __future__ import annotations

import base64
import os
from dataclasses import dataclass

from agent_framework import workflow

from generation import generate_poster
from review_agent import (
    ComplianceIssue,
    ImageInput,
    Review,
    create_review_agent,
    review_generated_image,
)

# Maximum number of generate attempts (1 initial + regenerations). Configurable
# via REVIEW_MAX_ATTEMPTS (e.g. lowered in the sandbox to fit gateway timeouts).
MAX_ATTEMPTS = max(1, int(os.environ.get("REVIEW_MAX_ATTEMPTS", "3")))

# Dev/test aid: when REVIEW_SIMULATE_NONCOMPLIANT is truthy, the FIRST review is
# forced to be non-compliant with a canned reason, so the full
# generate -> flag -> regenerate -> notify flow can be exercised deterministically
# without depending on the image model producing (or refusing) borderline content.
# Off by default; never enable in production.
SIMULATE_NONCOMPLIANT = os.environ.get("REVIEW_SIMULATE_NONCOMPLIANT", "").strip().lower() in (
    "1",
    "true",
    "yes",
    "on",
)


def _simulated_issue(language: str | None) -> ComplianceIssue:
    if language and language.strip().lower().startswith("zh"):
        detail = (
            "（测试模拟）系统检测到海报可能存在宗教相关的敏感元素，为演示合规流程已自动重新生成。"
        )
    else:
        detail = (
            "(Simulated) The poster was flagged for potentially religion-sensitive content "
            "to demonstrate the compliance flow; a new version was regenerated."
        )
    return ComplianceIssue(category="religion", detail=detail, severity="medium")


@dataclass
class WorkflowRequest:
    prompt: str
    reference_images: list[ImageInput]
    size: str = "1024x1536"
    quality: str = "high"
    # BCP-47 tag for the language the user-facing review reason should use.
    language: str | None = None


@dataclass
class WorkflowResult:
    image_base64: str
    content_type: str
    review: Review
    attempts: int
    regenerated: bool
    compliant: bool
    # Issues from the first review that flagged the poster as non-compliant. This
    # is the reason a regeneration was triggered, surfaced to the user.
    flagged_issues: list[ComplianceIssue]


# One shared review agent instance for the process.
_review_agent = None


def _get_review_agent():
    global _review_agent
    if _review_agent is None:
        _review_agent = create_review_agent()
    return _review_agent


def _revised_prompt(base_prompt: str, verdict: Review) -> str:
    """Fold the review agent's compliance feedback into the next generation prompt."""
    hint = (verdict.revision_hint or "").strip()
    if not hint:
        hint = (
            "Ensure the poster is culturally respectful and inclusive: avoid ethnic or "
            "religious stereotypes and any non-inclusive depictions of people."
        )
    return (
        f"{base_prompt}\n\n"
        "COMPLIANCE REQUIREMENT (a prior version was flagged by an automated compliance "
        f"review): {hint} "
        "Do not include any content that is ethnically or religiously insensitive, and "
        "keep the imagery inclusive."
    )


@workflow
async def poster_review_workflow(request: WorkflowRequest) -> WorkflowResult:
    """Generate a poster, review it for compliance, and regenerate on problems."""
    prompt = request.prompt
    generated: ImageInput | None = None
    verdict: Review | None = None
    attempts = 0
    flagged_issues: list[ComplianceIssue] = []

    while attempts < MAX_ATTEMPTS:
        attempts += 1
        generated = generate_poster(
            prompt, request.reference_images, request.size, request.quality
        )
        # Dev/test simulation: force the first pass to be non-compliant so the
        # regenerate + notify flow is always exercised. Skip the (discarded) real
        # review on this pass to save a round-trip.
        if SIMULATE_NONCOMPLIANT and attempts == 1:
            verdict = Review(
                compliant=False,
                issues=[_simulated_issue(request.language)],
                revision_hint="",
            )
        else:
            verdict = await review_generated_image(
                _get_review_agent(),
                request.prompt,
                request.reference_images,
                generated,
                language=request.language,
            )
        if verdict.compliant:
            break
        # Record the first non-compliant verdict as the reason we regenerated.
        if not flagged_issues:
            flagged_issues = verdict.issues
        # Not compliant: fold the reviewer's hint back in and try again (if attempts
        # remain). In simulation, keep the original clean prompt so the regeneration
        # doesn't add religion-heavy text that can trip the image model's own
        # moderation during the demo.
        prompt = request.prompt if SIMULATE_NONCOMPLIANT else _revised_prompt(request.prompt, verdict)

    return WorkflowResult(
        image_base64=base64.b64encode(generated.data).decode("ascii"),
        content_type=generated.content_type,
        review=verdict,
        attempts=attempts,
        regenerated=attempts > 1,
        compliant=verdict.compliant,
        flagged_issues=flagged_issues,
    )


async def run_workflow(request: WorkflowRequest) -> WorkflowResult:
    """Convenience wrapper that runs the workflow and returns its single output."""
    events = await poster_review_workflow.run(request)
    return events.get_outputs()[0]
