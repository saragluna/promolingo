# PromoLingo review workflow (Python + Microsoft Agent Framework)

A **Microsoft Agent Framework** workflow that orchestrates the model-facing
`generate → review` pipeline for restaurant posters. It is written in Python to
match the [`image-generation`](../image-generation) hosted agent, and it uses
the Agent Framework's workflow engine and a vision **review agent**.

```
WorkflowRequest(prompt, reference_images)
        │
        ▼
  generate_poster (gpt-image-1)            ← generation.py
        │  PNG
        ▼
  ReviewAgent (Agent Framework, gpt-5.4)   ← review_agent.py
        │  structured verdict
        ▼
  WorkflowResult { image, review, rejected }
```

The Node backend (`server/`) keeps its existing responsibilities — uploads,
validation, prompt composition, storage, and the public API — and calls this
service for the generate-and-review step.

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
| `review_agent.py` | The Agent Framework vision **review agent** and its structured `Review` output. |
| `generation.py` | The generation step (a `gpt-image-1` edit call). |
| `workflow.py` | The `@workflow` that runs generate → review and decides `rejected`. |
| `server.py` | A minimal HTTP host (`POST /invoke`) the Node backend calls. |

## Contract

`POST /invoke`:

```json
{
  "prompt": "Create a modern poster ...",
  "size": "1024x1536",
  "quality": "high",
  "images": [{ "contentType": "image/png", "data": "BASE64" }]
}
```

Response:

```json
{
  "image": { "data": "BASE64_PNG", "contentType": "image/png" },
  "review": {
    "meetsRequirements": false,
    "issues": [{ "category": "text_fidelity", "detail": "...", "severity": "high" }],
    "summary": "..."
  },
  "rejected": true
}
```

`rejected` is `true` when the review agent judges the poster as not meeting the
requirements. The Node backend then replaces the poster with a rejected
placeholder.

## Prerequisites

- Python 3.10+
- Azure OpenAI resource with `gpt-image-1` and a vision chat deployment (`gpt-5.4`)
- `az login` (keyless auth)

## Run

```bash
cd agents/review-workflow
python -m venv .venv
./.venv/bin/pip install -r requirements.txt
cp .env.example .env      # already points at the jimmy-0716-test resource

az login
./.venv/bin/python server.py     # listens on :3003
```

Then point the Node backend at it:

```dotenv
REVIEW_WORKFLOW_ENABLED=true
REVIEW_WORKFLOW_URL=http://127.0.0.1:3003/invoke
```

## Offline tests

```bash
./.venv/bin/python -m unittest test_workflow.py
```
