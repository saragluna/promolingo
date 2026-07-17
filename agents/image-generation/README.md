# PromoLingo image-generation hosted agent

This service moves the model-facing image-generation capability into a
Microsoft Foundry Hosted Agent. It implements the `invocations` protocol
because poster and menu-image generation use a structured,
non-conversational payload.

Each invocation makes two model calls:

1. `gpt-5.6-sol` receives the merchant request and reference images through the
   project-scoped Responses API and produces a final generation prompt.
2. `gpt-image-2` receives that prompt through the OpenAI v1
   `images/generations` API and returns the generated PNG.

The existing Node backend remains responsible for multipart uploads, business
prompt composition, generated-image storage, and the public API contract.

## Contract

`POST /invocations` accepts:

```json
{
  "prompt": "Create a modern restaurant poster...",
  "size": "1024x1536",
  "quality": "high",
  "images": [
    {
      "filename": "restaurant.png",
      "contentType": "image/png",
      "data": "BASE64_IMAGE_DATA"
    }
  ]
}
```

The response contains the generated image:

```json
{
  "image": {
    "data": "BASE64_GENERATED_PNG",
    "contentType": "image/png"
  },
  "model": "gpt-image-2",
  "planningModel": "gpt-5.6-sol",
  "generationPrompt": "A self-contained prompt produced by the planning model"
}
```

The agent accepts 1–5 PNG, JPEG, or WEBP inputs, with a default limit of 10 MB
per decoded image. The backend enforces the same limits before invoking it.

## Local unit tests

The core tests do not require Azure credentials:

```bash
python3 -m unittest -v test_image_agent.py
```

## Configure Azure Developer CLI

Prerequisites:

- Python 3.13+
- Azure Developer CLI 1.25.3+
- `azd` Foundry Agents and Projects extensions
- A Foundry resource with `gpt-5.6-sol` and `gpt-image-2` deployments
- Foundry Project Manager on the project for deployment

```bash
azd extension install azure.ai.agents
azd extension install azure.ai.projects
az login
azd auth login

cd agents/image-generation
azd env new
azd env set AZURE_AI_PROJECT_ENDPOINT \
  https://ACCOUNT.services.ai.azure.com/api/projects/PROJECT
azd env set AZURE_AI_MODEL_PROJECT_ENDPOINT \
  https://hj-hackthon-swc-resource.services.ai.azure.com/api/projects/hj-hackthon-swc
azd env set AZURE_AI_IMAGE_ENDPOINT \
  https://hj-hackthon-swc-resource.services.ai.azure.com/openai/v1/images/generations
azd env set AZURE_AI_TEXT_MODEL_DEPLOYMENT gpt-5.6-sol
azd env set AZURE_AI_IMAGE_MODEL_DEPLOYMENT gpt-image-2
read -s "AZURE_AI_API_KEY?Azure AI API key: "
azd env set AZURE_AI_API_KEY "$AZURE_AI_API_KEY"
unset AZURE_AI_API_KEY
```

`AZURE_AI_PROJECT_ENDPOINT` identifies the project that hosts this Hosted
Agent. `AZURE_AI_MODEL_PROJECT_ENDPOINT` identifies the separate project that
hosts `gpt-5.6-sol`. `azd` stores the API key in the gitignored active
environment under `.azure/<environment>/.env` and resolves
`${AZURE_AI_API_KEY}` only when it deploys the agent version. The key is not
embedded in the container image or committed to Git. Treat access to Hosted
Agent version configuration as privileged because deployed environment values
can be inspected by authorized project administrators. API-key authentication
avoids a model-inference RBAC assignment, but the Hosted Agent endpoint still
uses its normal Foundry caller authorization.

## Run locally

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
azd ai agent run
```

Send a JSON file matching the contract:

```bash
azd ai agent invoke --local --protocol invocations -f request.json
```

## Deploy

Provisioning or deployment can create billable Azure resources:

```bash
azd provision
azd deploy
```

After deployment, copy the full invocations endpoint into the backend as
`FOUNDRY_IMAGE_AGENT_ENDPOINT` and set
`IMAGE_GENERATION_PROVIDER=hosted-agent`. Assign the backend workload identity
the **Foundry Agent Consumer** role on the project or on this specific agent.

The backend obtains an Entra token for `https://ai.azure.com/.default`; no agent
API key is required.
