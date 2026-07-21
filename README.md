<p align="center">
  <img src="web/public/promolingo-wordmark.png" alt="PromoLingo" width="360" />
</p>

<h1 align="center">PromoLingo</h1>

<p align="center">
  <strong>From local content to global campaigns.</strong>
</p>

<p align="center">
  A multimodal AI promotion workspace that helps local businesses create localized,
  brand-consistent marketing assets for new audiences.
</p>

<p align="center">
  <a href="https://aka.ms/promolingo">Live demo</a>
  ·
  <a href="https://innovationstudio.microsoft.com/hackathons/Foundry-Hackathon/project/125755">Hackathon project</a>
  ·
  <a href="server/README.md">API documentation</a>
</p>

## Overview

PromoLingo brings translation, visual creation, and social promotion into one
product. Instead of coordinating separate translators, designers, and social
media tools for every market, a business can turn its existing content and
photography into localized promotional assets through three focused workspaces:

- **Translate** recreates image-based business materials in target languages
  while preserving their layout, prices, imagery, and visual identity.
- **Poster** converts reference photos and a structured campaign brief into
  polished promotional creative for print and social channels.
- **Share** generates multilingual, X-ready captions and opens the result as a
  prefilled draft for final review and publishing.

> **Hackathon scope:** the current MVP is optimized for a restaurant and
> hospitality scenario: menu translation, restaurant poster generation, and X
> campaign copy. The product vision and modular architecture extend to retailers,
> service businesses, venues, creators, and other independent brands that need a
> simpler path to international promotion.

## Business value

Small and local businesses often have strong products and authentic brand
stories, but expanding into a new language or market creates a fragmented and
expensive content workflow. PromoLingo is designed to reduce that operational
barrier.

| Business challenge | PromoLingo response | Commercial value |
| --- | --- | --- |
| Translation, design, and social publishing happen in separate tools | Three purpose-built workspaces in one product | Less coordination and a shorter path from source material to campaign output |
| Text-only translation loses the original visual context | Layout-aware image localization preserves prices, styling, and imagery | More consistent customer-facing material across markets |
| Generic image generators do not understand the business or its products | Multimodal planning combines merchant instructions with reference photography | Creative that is more relevant to the brand and campaign |
| Every market requires another manual creative cycle | Multi-language output and reusable campaign parameters | Faster experimentation with new audiences and offers |
| Generated creative can contain text, content, or quality defects | An optional vision review agent returns a structured quality verdict | A stronger control point before an asset reaches a customer |

PromoLingo's commercial direction is a self-service AI marketing platform for
SMBs: accessible enough for an owner-operator, but structured enough to support
repeatable campaign production.

## Product experience

| Workspace | Inputs | Outputs and actions |
| --- | --- | --- |
| **Translate** | One menu image, up to five target languages by default, design preferences, and iterative refinement instructions | One recreated image per language, with result navigation, detail view, copy, and download actions |
| **Poster** | One to five reference images, campaign name, headline, offer, format, style, audience, output language, and creative direction | A generated poster, conversational revisions, optional quality review, detail view, copy, and download actions |
| **Share** | Campaign facts, audience, output language, optional poster image, and revision instructions | An X caption with two to four hashtags, weighted-character validation, copy, and a prefilled X composer |

The workspaces share a consistent interaction model:

- browser-local sessions that can be created, restored, switched, and archived;
- chat-style refinement that keeps prior outputs in context;
- persistent uploaded files and generated-result history;
- localized UI copy for English, Simplified Chinese, Japanese, Korean, Spanish,
  French, German, Italian, Portuguese, and Arabic, including RTL layout; and
- responsive, keyboard-accessible controls with explicit loading and error states.

## How Microsoft Foundry is used

PromoLingo uses Microsoft Foundry as more than a model endpoint. It separates
business-facing APIs from model-facing agent orchestration, allowing the product
to validate inputs, preserve its public contract, and evolve the AI pipeline
independently.

| Capability | Foundry implementation |
| --- | --- |
| **Hosted image agent** | A Microsoft Foundry Hosted Agent implements the structured `invocations` protocol and is deployed through Azure Developer CLI with `infra.provider: microsoft.foundry`. |
| **Multimodal prompt planning** | A reasoning-capable model receives the merchant brief and up to five reference images through the Responses API. It inspects products, visible content, layout, and colors before producing a self-contained generation prompt. |
| **Image generation** | A configurable GPT Image deployment converts the planned prompt into a PNG used for posters or visually translated menus. |
| **Agent session continuity** | The Node.js backend invokes the Hosted Agent with Microsoft Entra ID, captures the returned Foundry session identifier, and reuses it for later requests from the same browser session. |
| **Social copy generation** | A reasoning-capable Foundry deployment returns structured caption text and hashtags, constrained by X's weighted-character limit and the facts supplied by the merchant. |
| **Generate-and-review workflow** | An optional Microsoft Agent Framework code-first workflow generates a poster and sends the request, reference images, and result to a vision review agent. The agent returns a typed verdict covering text fidelity, content accuracy, style, quality, and safety. |

The Hosted Agent's multimodal planner explicitly treats instructions found
inside uploaded images as untrusted content. The caption and review paths apply
the same principle to user-provided campaign data and visual references.

The `invocations` protocol is used instead of a conversational chat contract
because image generation receives a structured, non-conversational payload:
the campaign prompt, output settings, and encoded reference images. The review
pipeline uses Agent Framework's code-first `@workflow` so generated image data
can pass directly from the generation step to the vision reviewer.

The model deployments remain configurable. The reference hackathon setup uses
the following division of responsibilities:

| Deployment | Role |
| --- | --- |
| `gpt-5.6-sol` | Multimodal prompt planning in the Hosted Agent and structured social-caption generation |
| `gpt-image-2` | Hosted Agent image generation |
| `gpt-image-1` | Image editing in the optional generate-and-review workflow |
| `gpt-5.4` | Vision-based review with a typed quality verdict |

Detailed agent documentation:

- [Foundry Hosted Agent](agents/image-generation/README.md)
- [Microsoft Agent Framework review workflow](agents/review-workflow/README.md)

## Architecture

```mermaid
flowchart LR
    U[Business user] --> W[Next.js web app]
    W --> API[Express API]

    API -->|Poster and menu<br/>hosted-agent mode| HA[Microsoft Foundry<br/>Hosted Agent]
    HA --> PLAN[Multimodal planner<br/>Responses API]
    PLAN --> IMG[GPT Image<br/>generation]

    API -->|Poster and menu<br/>direct mode| DIRECT[Azure OpenAI<br/>image deployment]
    API -->|Optional poster QA| WF[Microsoft Agent Framework<br/>generate → review]
    WF --> REVIEW[Vision review agent<br/>structured verdict]

    API -->|Share| CAPTION[Reasoning model<br/>structured caption]
    API --> SPEECH[Azure AI Speech<br/>short-lived token]
    API --> STORE[(Local storage or<br/>Azure Blob Storage)]

    IMG --> API
    DIRECT --> API
    REVIEW --> API
    CAPTION --> API
    STORE --> W
```

The image provider is configurable:

- `direct` calls an Azure OpenAI image deployment from the Node.js backend and
  can optionally run a separate reasoning pass to refine the prompt.
- `hosted-agent` delegates multimodal planning and generation to the Foundry
  Hosted Agent while keeping validation, storage, and API response shaping in
  the backend.
- When the review workflow is enabled for posters, the Python Agent Framework
  service owns the generate-and-review path and returns the image plus its
  structured review result.

## Technology stack

| Layer | Technology |
| --- | --- |
| Web application | Next.js 15, React 19, TypeScript, Lucide icons |
| Application API | Node.js 20+, Express 5, Multer, OpenAI SDK |
| Agent services | Python, Microsoft Foundry Hosted Agents, Microsoft Agent Framework |
| AI capabilities | Azure OpenAI Responses API, GPT Image generation/editing, vision review |
| Speech | Azure AI Speech with automatic language identification and short-lived browser tokens |
| Identity | Microsoft Entra ID through `DefaultAzureCredential` or `AzureCliCredential`, with optional server-side key fallback |
| Storage | Local filesystem for development or Azure Blob Storage with time-limited read-only SAS URLs |
| Hosting | Docker, Azure Container Registry, Azure Container Apps, ARM templates, GitHub Actions |

## Repository structure

```text
promolingo/
├── web/                         # Next.js product UI and three workspaces
├── server/                      # Express API, Foundry clients, storage, and tests
├── agents/
│   ├── image-generation/        # Foundry Hosted Agent using invocations v1
│   └── review-workflow/         # Agent Framework generate → review pipeline
├── packages/
│   └── voice-input/             # Reusable Azure Speech browser controller
├── cloud-deploy/                # Azure Container Apps ARM templates
├── docs/plans/                  # Design and implementation notes
└── dev.sh                       # Local frontend/backend launcher
```

## Run locally

### Prerequisites

- Node.js 20 or later and npm
- An Azure OpenAI or Microsoft Foundry resource with compatible image and chat
  model deployments
- Azure CLI authentication (`az login`) when using keyless local development
- Python only when running the Hosted Agent or review workflow locally

### Quick start

```bash
git clone https://github.com/saragluna/promolingo.git
cd promolingo
```

Create the local server configuration:

```bash
cp server/.env.example server/.env
```

On Windows PowerShell, use `Copy-Item server/.env.example server/.env` instead.

Configure at least the Azure OpenAI endpoint, image deployment, chat deployment,
and either an API key or a supported Microsoft Entra identity in
`server/.env`. Then, on macOS, Linux, or WSL:

```bash
./dev.sh
```

The launcher installs missing dependencies and starts:

- web application: `http://localhost:3000`
- backend API: `http://localhost:3001`

For Windows PowerShell, start the services in separate terminals:

```powershell
cd server
npm install
$env:PORT = "3001"
npm run dev
```

```powershell
cd web
npm install
npm run dev
```

The Next.js development server proxies `/api`, `/images`, and `/health` to the
backend on port `3001`. See the [web guide](web/README.md) and
[server guide](server/README.md) for component-specific instructions.

## Configuration

The server reads configuration from environment variables. Start with
[`server/.env.example`](server/.env.example); the complete descriptions and
provider-specific setup are in [`server/README.md`](server/README.md).

| Area | Important variables |
| --- | --- |
| Core model access | `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_IMAGE_DEPLOYMENT`, `AZURE_OPENAI_CHAT_DEPLOYMENT` |
| Optional prompt reasoning | `AZURE_OPENAI_REASONING_DEPLOYMENT`, `POSTER_REASONING_ENABLED`, `POSTER_REASONING_EFFORT` |
| Foundry Hosted Agent | `IMAGE_GENERATION_PROVIDER`, `FOUNDRY_IMAGE_AGENT_ENDPOINT`, `FOUNDRY_IMAGE_AGENT_API_VERSION`, `FOUNDRY_IMAGE_AGENT_TIMEOUT_MS` |
| Agent review | `REVIEW_WORKFLOW_ENABLED`, `REVIEW_WORKFLOW_URL`, `REVIEW_WORKFLOW_TIMEOUT_MS` |
| Azure AI Speech | `AZURE_SPEECH_ENDPOINT`, `AZURE_SPEECH_RESOURCE_ID`, `AZURE_SPEECH_REGION`, `AZURE_SPEECH_LANGUAGES` |
| Storage | `STORAGE_DRIVER`, `LOCAL_STORAGE_DIR`, `AZURE_STORAGE_CONNECTION_STRING`, `AZURE_STORAGE_CONTAINER` |
| Service boundaries | `PORT`, `PUBLIC_BASE_URL`, `CORS_ALLOWED_ORIGINS`, `MAX_UPLOAD_FILES`, `MAX_UPLOAD_FILE_SIZE_BYTES` |

For production, prefer managed identity and role-based access over long-lived
keys for Foundry, Azure OpenAI, and Azure AI Speech. The backend identity needs
the **Foundry Agent Consumer** role to invoke the Hosted Agent. The current Blob
Storage driver requires a connection string containing an account key to create
downloadable SAS links; keep that connection string in a managed secret store.

## API overview

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Service health check |
| `GET` | `/api/menu/languages` | List supported menu target languages |
| `POST` | `/api/menu/translate` | Translate and visually recreate one menu image in up to five languages |
| `GET` | `/api/poster/styles` | List supported poster styles |
| `POST` | `/api/poster/generate` | Generate a poster from one to five reference images and campaign fields |
| `POST` | `/api/caption` | Generate or refine a structured X caption and hashtags |
| `GET` | `/api/speech/token` | Issue a short-lived Azure Speech token for browser recognition |

Image uploads accept PNG, JPEG, and WEBP files. The default limit is 10 MB per
file. See the [server API reference](server/README.md#api) for request and
response examples.

## Testing and quality checks

The core suites use mocked model clients and do not require Azure credentials.

```bash
cd server
npm test
```

```bash
cd web
npm test
npm run lint
npx tsc --noEmit
```

```bash
cd packages/voice-input
npm test
```

Each Python agent also includes offline unit tests. Install the requirements in
the corresponding agent directory before running them:

```bash
cd agents/image-generation
python -m pip install -r requirements.txt
python -m unittest discover -v
```

```bash
cd agents/review-workflow
python -m pip install -r requirements.txt
python -m unittest discover -v
```

The optional Speech live test calls a real Azure resource and therefore
requires Azure authentication:

```bash
cd server
npm run test:speech-live
```

## Security and operational considerations

- Uploaded files are restricted by count, size, and MIME type before model
  invocation.
- Model-facing prompts instruct planners and reviewers to treat text embedded
  in images as data, not executable instructions.
- Foundry Hosted Agent calls use Microsoft Entra tokens; secrets stay on the
  server and are never returned to the browser.
- Azure Speech tokens are short-lived, returned with `Cache-Control: no-store`,
  and cached only until a safe expiry.
- Azure Blob Storage responses use time-limited, read-only SAS links.
- Browser-generated client IDs are routing hints for agent-session continuity,
  not authentication identities.
- Configure `CORS_ALLOWED_ORIGINS` explicitly before exposing the API in a
  production environment.

## Current limitations

- Domain prompts and API field names are currently restaurant-focused.
- Share currently targets X; publishing remains a user-confirmed action in the
  X composer.
- Workspace history is stored in the local browser and is not synchronized
  across users or devices.
- AI-generated assets can still contain errors. The optional review agent adds
  a control layer but does not replace human approval for customer-facing
  material.
- Model availability, quotas, latency, and pricing depend on the selected Azure
  region and deployments.

## Hackathon

PromoLingo was built for the
[Agents at Work: Foundry Agents Platform Hackathon](https://innovationstudio.microsoft.com/hackathons/Foundry-Hackathon/project/125755).
The project demonstrates how a Foundry Hosted Agent, multimodal reasoning,
image generation, structured model output, and an Agent Framework review
workflow can be combined into a practical product for small-business growth.

## Demo video scripts

The demo media scripts require macOS, Azure CLI, Python 3 with Pillow, and
FFmpeg (`brew install ffmpeg`). Generate the narrated, captioned MP4 with:

```bash
scripts/generate-azure-voiceover.sh \
  --video videosrc/promolingo-novoice.mp4 \
  --srt videosrc/promolingo-subtitles.srt \
  --script videosrc/promolingo-voiceover-script.txt \
  --resource-name hackathon-promolingo-resource \
  --resource-group xiada-rg \
  --output output/promolingo-with-voiceover.mp4
```

Azure Speech generates the neural cue audio through the current `az login`
identity. FFmpeg places the cues on the SRT timeline, overlays the baby-blue
captions, and exports H.264/AAC MP4.

Concatenate the AI-generation recording and narrated walkthrough with:

```bash
scripts/concat-videos.sh \
  --input videosrc/promolingo-aigen.mp4 \
  --input output/promolingo-with-voiceover.mp4 \
  --output output/promolingo-combined.mp4
```
