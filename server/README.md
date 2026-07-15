# PromoLingo Poster Server

A Node.js backend that generates a promotional **restaurant poster** from a few
reference photos and a text prompt, using **Azure AI Foundry** (Azure OpenAI
`gpt-image-1`). The generated poster is automatically saved to storage and a
downloadable image link is returned to the caller.

## How it works

1. The client uploads **1–5 images** (restaurant environment and food) plus
   optional fields such as the desired poster **style** and a free-text prompt.
2. The server composes a prompt and calls the Azure AI Foundry image model
   (`gpt-image-1`) using its **image edits** capability, which accepts multiple
   reference images and returns a single, newly composed poster.
3. The poster is saved to the configured storage (local disk or Azure Blob
   Storage) and a **downloadable URL** is returned.

### Why `gpt-image-1`?

The task is "given reference photos + a prompt, produce a new stylised image".
Among the image models available in Azure AI Foundry, `gpt-image-1` is the best
fit because it supports **multi-image input and editing** — you can pass all of
the restaurant/food photos as references. DALL·E 3, by contrast, only supports
text-to-image generation (no reference images), so it cannot use the uploaded
photos.

## Prerequisites

- **Node.js 20+**
- An **Azure AI Foundry / Azure OpenAI** resource with a `gpt-image-1`
  deployment. See
  [Azure OpenAI image generation](https://learn.microsoft.com/azure/ai-services/openai/how-to/dall-e).
- (Optional) An **Azure Storage** account if you want to store posters in Azure
  Blob Storage instead of on local disk.
- An **Azure Speech** resource is required for browser voice input.

## Setup

```bash
cd server
npm install
cp .env.example .env
# edit .env and fill in your Azure AI Foundry endpoint + deployment
npm start
```

The server listens on `http://localhost:3000` by default.

### Configuration

All configuration is via environment variables (see [`.env.example`](.env.example)).

| Variable | Required | Description |
| --- | --- | --- |
| `AZURE_OPENAI_ENDPOINT` | ✅ | Endpoint of your Azure AI Foundry / Azure OpenAI resource. |
| `AZURE_OPENAI_API_KEY` | ⛔️/✅ | API key. Leave empty to use Microsoft Entra ID (`DefaultAzureCredential`). |
| `AZURE_OPENAI_IMAGE_DEPLOYMENT` | ✅ | Deployment name of the image model (default `gpt-image-1`). |
| `AZURE_OPENAI_API_VERSION` | | Azure OpenAI API version (default `2025-04-01-preview`). |
| `AZURE_SPEECH_ENDPOINT` | ✅ for key auth | Resource endpoint used by the optional key-token fallback. |
| `AZURE_SPEECH_KEY` | Optional | Speech resource key fallback. Leave empty when keys are disabled. |
| `AZURE_SPEECH_RESOURCE_ID` | ✅ for OAuth | Full Azure resource ID. When set, OAuth is preferred over key authentication. |
| `AZURE_SPEECH_REGION` | ✅ for voice | Speech resource region, such as `japaneast`. |
| `AZURE_SPEECH_LANGUAGES` | | Comma-separated automatic language detection candidates. At-start detection uses at most the first four. |
| `POSTER_IMAGE_SIZE` | | Output size: `1024x1024`, `1024x1536`, `1536x1024`, `auto`. |
| `POSTER_IMAGE_QUALITY` | | `low`, `medium`, `high`, or `auto`. |
| `MAX_UPLOAD_FILES` | | Max number of reference images (default `5`). |
| `MAX_UPLOAD_FILE_SIZE_BYTES` | | Max size per image in bytes (default 10 MB). |
| `MENU_MAX_TARGET_LANGUAGES` | | Max target languages per menu translation request (default `5`). |
| `STORAGE_DRIVER` | | `local` (default) or `azure`. |
| `LOCAL_STORAGE_DIR` | | Directory for the local driver (default `generated`). |
| `PUBLIC_BASE_URL` | | Absolute base URL used to build download links (local driver). |
| `AZURE_STORAGE_CONNECTION_STRING` | ✅ if `azure` | Storage connection string (must include the account key for SAS links). |
| `AZURE_STORAGE_CONTAINER` | | Blob container name (default `posters`). |
| `AZURE_STORAGE_SAS_EXPIRY_MINUTES` | | Lifetime of the returned SAS link (default `60`). |

### Authentication to Azure AI Foundry

- **API key**: set `AZURE_OPENAI_API_KEY`.
- **Keyless (recommended for production)**: leave `AZURE_OPENAI_API_KEY` empty.
  The server then uses `DefaultAzureCredential`, so it works with `az login`,
  managed identity, environment credentials, etc. Grant your identity the
  **Cognitive Services OpenAI User** role on the resource.

## API

### `POST /api/poster/generate`

Generate a poster. Request must be `multipart/form-data`.

| Field | Type | Description |
| --- | --- | --- |
| `images` | file (1–5) | Reference photos (PNG, JPEG or WEBP). |
| `style` | text | Optional. One of the values from `GET /api/poster/styles`. |
| `prompt` | text | Optional. Free-text description of the poster. |
| `restaurantName` | text | Optional. Restaurant name to feature. |
| `additionalDetails` | text | Optional. Any extra instructions. |

**Response** `201 Created`:

```json
{
  "imageUrl": "http://localhost:3000/images/poster-...png",
  "storageKey": "poster-...png",
  "prompt": "Create a single, high-quality promotional poster ..."
}
```

`imageUrl` is a downloadable link to the generated poster.

Example:

```bash
curl -X POST http://localhost:3000/api/poster/generate \
  -F "images=@restaurant.jpg" \
  -F "images=@dish.jpg" \
  -F "style=modern" \
  -F "restaurantName=Bella Napoli" \
  -F "prompt=Highlight the wood-fired pizza and cosy atmosphere"
```

### `GET /api/poster/styles`

Returns the list of supported poster styles.

### `POST /api/menu/translate`

Translate a menu image into one or more target languages. Request must be
`multipart/form-data`.

| Field | Type | Description |
| --- | --- | --- |
| `image` | file | Required. Source menu image (PNG, JPEG or WEBP). |
| `targetLanguages` | text | Required. One or more ISO 639-1 codes from `GET /api/menu/languages` (e.g. `fr`, `es`, `ja`). Provide a comma-separated list (`fr,es`) or repeat the field. |
| `targetLanguage` | text | Deprecated alias for `targetLanguages` accepting a single code. |

The model recreates the menu with all text rendered in each requested language,
preserving the original layout and styling as closely as possible. Each language
is produced by a separate `gpt-image-1` image edit call (the model cannot render
different languages in a single call), so the number of languages per request is
capped by `MENU_MAX_TARGET_LANGUAGES` (default `5`). Duplicate languages are
collapsed.

**Response** `201 Created`:

```json
{
  "results": [
    {
      "imageUrl": "http://localhost:3000/images/poster-...png",
      "storageKey": "poster-...png",
      "targetLanguage": "fr"
    },
    {
      "imageUrl": "http://localhost:3000/images/poster-...png",
      "storageKey": "poster-...png",
      "targetLanguage": "es"
    }
  ]
}
```

Each `imageUrl` is a downloadable link to a translated menu image. Requests fail
with `400` for a missing/invalid image, an unsupported language, or when more
than `MENU_MAX_TARGET_LANGUAGES` languages are requested, and with `502` if a
model call fails.

Example:

```bash
curl -X POST http://localhost:3000/api/menu/translate \
  -F "image=@menu.jpg" \
  -F "targetLanguages=fr,es"
```

### `GET /api/menu/languages`

Returns the list of supported target languages as `{ code, name }` entries.

### `GET /api/speech/token`

Returns a short-lived Azure Speech token for browser recognition. The response
is marked `Cache-Control: no-store` and never contains the Speech resource key.

```json
{
  "token": "...",
  "region": "japaneast",
  "languages": ["ja-JP", "en-US", "zh-CN", "ko-KR"],
  "expiresInSeconds": 3540
}
```

The browser voice module in `packages/voice-input` consumes this endpoint. It
creates the Speech config from the authorization token and region, then supplies
the automatic language candidate configuration to the SDK.

#### Azure Speech OAuth

When resource keys are disabled, set `AZURE_SPEECH_RESOURCE_ID` and leave
`AZURE_SPEECH_KEY` empty. The server uses `DefaultAzureCredential` with the
`https://cognitiveservices.azure.com/.default` scope and returns a wrapped
Speech authorization token; the Entra access token is never logged or persisted.

The server caches the wrapped Entra token in process memory until its safe
expiry and coalesces concurrent refresh requests. The browser also reuses the
returned short-lived token until one minute before expiry. Tokens are never
written to disk or browser storage.

For local development, run `az login`. In Azure, assign the app's managed
identity the **Cognitive Services Speech User** role on the Speech resource.
Service-principal authentication is also supported through the standard
`AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, and `AZURE_CLIENT_SECRET` variables.

The Speech resource must have a custom domain enabled for Microsoft Entra
authentication. The configured endpoint should look like
`https://YOUR-RESOURCE.cognitiveservices.azure.com/`.

### `GET /health`

Health check, returns `{ "status": "ok" }`.

### Speech browser debug page

Start the server and open `http://localhost:3000/speech-debug/`. The standalone
page checks OAuth token readiness, supports click-to-toggle and push-to-talk,
and displays the detected language, final transcript, segments, and normalized
errors. It loads the browser Speech SDK from Microsoft's official package URL
and does not display or log authorization tokens.

## Storage

- **local** (default): posters are written to `LOCAL_STORAGE_DIR` and served from
  the `/images/<file>` route, so `imageUrl` is directly downloadable.
- **azure**: posters are uploaded to Azure Blob Storage and `imageUrl` is a
  time-limited read-only **SAS link**.

## Testing

```bash
npm test
```

The tests use a mocked Azure client and the local storage driver, so they run
without any Azure credentials.

To exercise the real Speech service with small 16 kHz mono WAV fixtures, first
authenticate with `az login` (or configure a supported service principal), then
run:

```bash
npm run test:speech-live
```

This explicit live suite is not included in `npm test`. It calls the existing
`GET /api/speech/token` route and verifies English, Mandarin, and Japanese
automatic language identification plus transcription. A silent fixture verifies
the expected `NoMatch` response. The assertions allow punctuation differences
but require the expected locale and at least one spoken keyword.

## Project structure

```
server/
├── src/
│   ├── app.js                  # Express app wiring
│   ├── index.js                # Server bootstrap
│   ├── config.js               # Environment configuration
│   ├── routes/
│   │   ├── poster.js           # Poster API routes + upload handling
│   │   ├── menu.js             # Menu translation API routes
│   │   └── speech.js           # Short-lived Speech token API
│   └── services/
│       ├── foundryClient.js    # Azure AI Foundry image generation
│       ├── prompt.js           # Prompt composition + style validation
│       ├── menu.js             # Menu languages + translation prompt
│       ├── speechToken.js      # Azure Speech OAuth / key authorization
│       └── storage.js          # Local / Azure Blob storage
├── test/                       # Offline tests (node:test)
└── live-test/                  # Explicit real Azure Speech tests + WAV fixtures
```
