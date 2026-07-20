# PromoLingo review workflow (Python + Microsoft Agent Framework)

A **Microsoft Agent Framework** workflow that orchestrates the model-facing
`generate → compliance review → regenerate` pipeline for restaurant posters. It
is written in Python to match the [`image-generation`](../image-generation)
hosted agent, and it uses the Agent Framework's workflow engine and a vision
**compliance review agent**.

```
WorkflowRequest(prompt, reference_images)
        │
        ▼
  generate_poster (gpt-image-1)            ← generation.py
        │  PNG
        ▼
  ReviewAgent (Agent Framework, gpt-5.4)   ← review_agent.py
        │  compliance verdict
        ▼
  compliant?  ── no ──▶ fold revision_hint into the prompt and
        │               regenerate (up to MAX_ATTEMPTS = 3)
        │ yes
        ▼
  WorkflowResult { image, review, attempts, regenerated, compliant }
```

The review agent checks the generated image for **compliance and inclusivity**
only — ethnicity, religion, and diversity & inclusion (DEI/D&I). When it flags a
problem, the workflow feeds a short revision hint back into the generation prompt
and regenerates, up to 3 attempts total. The Node backend (`server/`) keeps its
existing responsibilities — uploads, validation, prompt composition, storage, and
the public API — and calls this service for the generate-and-review step.

## Why Python + code-first workflow

The [`image-generation`](../image-generation) hosted agent is Python, so the
review agent and orchestration are Python too. The orchestration uses the Agent
Framework's **code-first** `@workflow` (not a Foundry *declarative* workflow):
declarative Foundry workflows are text-only and can't carry images, whereas the
code-first workflow passes images between the generation and review steps
directly.

## Files

| File | Role |
| --- | --- |
| `review_agent.py` | The Agent Framework vision **compliance review agent** and its structured `Review` output. |
| `generation.py` | The generation step (a `gpt-image-1` edit call). |
| `workflow.py` | The `@workflow` that runs generate → review and regenerates on compliance problems. |
| `server.py` | A minimal HTTP host (`POST /invoke`) the Node backend calls. |

## Contract

`POST /invoke`:

```json
{
  "prompt": "Create a modern poster ...",
  "size": "1024x1536",
  "quality": "high",
  "language": "zh-CN",
  "images": [{ "contentType": "image/png", "data": "BASE64" }]
}
```

`language` (optional) is a BCP-47 tag; when set, the review agent writes each
issue's `detail` (the user-facing reason) in that language.

Response:

```json
{
  "image": { "data": "BASE64_PNG", "contentType": "image/png" },
  "review": {
    "compliant": true,
    "attempts": 2,
    "regenerated": true,
    "issues": [
      { "category": "religion", "detail": "…reason…", "severity": "high" }
    ]
  }
}
```

`issues` holds the reason the poster was regenerated — the findings from the
**first** review that flagged a compliance problem (empty when nothing was ever
flagged). `regenerated` is `true` when at least one automatic regeneration ran;
`compliant` is the verdict on the final returned image. `attempts` is how many
images were generated (1–`REVIEW_MAX_ATTEMPTS`, default 3).

The Node backend always returns the final image; when `regenerated` is true the
web app posts a chat message from the assistant explaining that the first version
was flagged (with the reason from `issues`) and was automatically regenerated.

## Prerequisites

- Python 3.10+
- Azure OpenAI resource with `gpt-image-1` and a vision chat deployment (`gpt-5.4`)
- Auth: an Azure OpenAI **API key** (`AZURE_OPENAI_API_KEY`) — matching the
  image-generation hosted agent — or `az login` (keyless) as a local fallback

## Run

```bash
cd agents/review-workflow
python -m venv .venv
./.venv/bin/pip install -r requirements.txt
cp .env.example .env      # already points at the jimmy-0716-test resource

# Auth: set an API key (matches the image-generation hosted agent)...
export AZURE_OPENAI_API_KEY=...   # or add it to .env
# ...or, for local keyless dev, omit the key and run: az login

./.venv/bin/python server.py     # listens on :3003
```

Then point the Node backend at it:

```dotenv
REVIEW_WORKFLOW_ENABLED=true
REVIEW_WORKFLOW_URL=http://127.0.0.1:3003/invoke
```

## Configuration

Optional environment variables read by the workflow service:

| Variable | Default | Purpose |
| --- | --- | --- |
| `AZURE_OPENAI_ENDPOINT` | *(required)* | Azure OpenAI resource endpoint. |
| `AZURE_OPENAI_API_KEY` | *(unset)* | API key for both the review agent and image generation. When unset, auth falls back to `az login` (`AzureCliCredential`). |
| `AZURE_OPENAI_API_VERSION` | `2025-04-01-preview` | Azure OpenAI API version. |
| `REVIEW_MODEL` | `gpt-5.4` | Vision chat deployment used by the review agent. |
| `AZURE_OPENAI_IMAGE_DEPLOYMENT` | `gpt-image-1` | Image deployment used for generation. |
| `REVIEW_MAX_ATTEMPTS` | `3` | Max generate attempts (1 initial + regenerations). Lower it (e.g. `2`) where a request must fit a short gateway timeout. |
| `REVIEW_SIMULATE_NONCOMPLIANT` | *(off)* | **Dev/test only.** When truthy (`1`/`true`), forces the first review to be non-compliant with a canned reason so the flag → regenerate → notify flow can be exercised without depending on the image model producing (or refusing) borderline content. Never enable in production. |

## Offline tests

```bash
./.venv/bin/python -m unittest test_workflow.py
```
