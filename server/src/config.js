// Centralised configuration loaded from environment variables.
// Values are read once at startup so the rest of the app can import `config`.
import 'dotenv/config';

function parseIntOr(value, fallback) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseBoolean(value) {
  return typeof value === 'string' && value.trim().toLowerCase() === 'true';
}

function parseCsv(value, fallback) {
  const items = (value || fallback)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return [...new Set(items)];
}

// Azure Speech DetectAudioAtStart language identification accepts at most four
// candidate languages. Keep the boundary here so every client receives a valid
// configuration even when an environment variable contains additional values.
const MAX_AT_START_LANGUAGE_CANDIDATES = 4;

export const config = {
  // HTTP server
  port: parseIntOr(process.env.PORT, 3000),

  // Azure AI Foundry / Azure OpenAI
  azureOpenAI: {
    endpoint: process.env.AZURE_OPENAI_ENDPOINT || '',
    apiKey: process.env.AZURE_OPENAI_API_KEY || '',
    apiVersion: process.env.AZURE_OPENAI_API_VERSION || '2025-04-01-preview',
    // Deployment name of the image model in Azure AI Foundry (e.g. gpt-image-1).
    imageDeployment: process.env.AZURE_OPENAI_IMAGE_DEPLOYMENT || 'gpt-image-1',
    // Optional reasoning-model deployment used to refine image prompts.
    reasoningDeployment: process.env.AZURE_OPENAI_REASONING_DEPLOYMENT || '',
    // Chat/reasoning-model deployment used to generate social-media captions.
    chatDeployment: process.env.AZURE_OPENAI_CHAT_DEPLOYMENT || 'gpt-5-mini',
  },

  // Azure Speech. OAuth is preferred when a resource ID is configured; the
  // optional key fallback also remains server-side.
  speech: {
    endpoint: process.env.AZURE_SPEECH_ENDPOINT || '',
    apiKey: process.env.AZURE_SPEECH_KEY || '',
    resourceId: process.env.AZURE_SPEECH_RESOURCE_ID || '',
    region: process.env.AZURE_SPEECH_REGION || '',
    languages: parseCsv(
      process.env.AZURE_SPEECH_LANGUAGES,
      'ja-JP,en-US,zh-CN,ko-KR',
    ).slice(0, MAX_AT_START_LANGUAGE_CANDIDATES),
  },

  // Image generation options
  image: {
    // "direct" calls the image deployment from this server. "hosted-agent"
    // delegates the model call to the Foundry Hosted Agent below.
    provider: (process.env.IMAGE_GENERATION_PROVIDER || 'direct').trim().toLowerCase(),
    // Supported sizes for gpt-image-1: 1024x1024, 1024x1536, 1536x1024, auto.
    size: process.env.POSTER_IMAGE_SIZE || '1024x1536',
    quality: process.env.POSTER_IMAGE_QUALITY || 'high',
    reasoningEnabled: parseBoolean(process.env.POSTER_REASONING_ENABLED),
    reasoningEffort: process.env.POSTER_REASONING_EFFORT || 'medium',
  },

  // Microsoft Foundry Hosted Agent using the invocations protocol.
  hostedImageAgent: {
    endpoint: process.env.FOUNDRY_IMAGE_AGENT_ENDPOINT || '',
    apiVersion: process.env.FOUNDRY_IMAGE_AGENT_API_VERSION || 'v1',
    // Container Apps HTTP ingress times out at 240 seconds. Keep a small
    // margin while allowing a scaled-to-zero Hosted Agent to cold-start.
    timeoutMs: parseIntOr(process.env.FOUNDRY_IMAGE_AGENT_TIMEOUT_MS, 230_000),
  },

  // Python Agent Framework review workflow (agents/review-workflow). When
  // enabled, the poster endpoint delegates generation + compliance review to
  // it; the workflow regenerates on compliance problems and the response
  // reports the verdict and whether a regeneration happened.
  reviewWorkflow: {
    enabled: parseBoolean(process.env.REVIEW_WORKFLOW_ENABLED),
    // Full invoke URL of the workflow service, e.g. http://127.0.0.1:3003/invoke
    url: process.env.REVIEW_WORKFLOW_URL || '',
    timeoutMs: parseIntOr(process.env.REVIEW_WORKFLOW_TIMEOUT_MS, 180_000),
  },

  // Menu translation options
  menu: {
    // Maximum number of target languages accepted per translation request.
    //
    // Menu translation fans out into one `gpt-image-1` image edit call per
    // language (each language needs its own prompt), so this bounds the number
    // of model calls per request. It stays within gpt-image-1's ceiling of 10
    // output images per request and keeps latency/cost predictable.
    maxTargetLanguages: parseIntOr(process.env.MENU_MAX_TARGET_LANGUAGES, 5),
  },

  // Upload limits
  upload: {
    maxFiles: parseIntOr(process.env.MAX_UPLOAD_FILES, 5),
    minFiles: 1,
    maxFileSizeBytes: parseIntOr(process.env.MAX_UPLOAD_FILE_SIZE_BYTES, 10 * 1024 * 1024),
  },

  // Storage: "azure" uses Azure Blob Storage, "local" saves to disk.
  storage: {
    driver: (process.env.STORAGE_DRIVER || 'local').toLowerCase(),
    // Local storage
    localDir: process.env.LOCAL_STORAGE_DIR || 'generated',
    // Public base URL used to build downloadable links for local storage.
    publicBaseUrl: process.env.PUBLIC_BASE_URL || '',
    // Azure Blob Storage
    azure: {
      connectionString: process.env.AZURE_STORAGE_CONNECTION_STRING || '',
      accountName: process.env.AZURE_STORAGE_ACCOUNT_NAME || '',
      containerName: process.env.AZURE_STORAGE_CONTAINER || 'posters',
      // Lifetime (in minutes) of the read-only SAS link returned to the client.
      sasExpiryMinutes: parseIntOr(process.env.AZURE_STORAGE_SAS_EXPIRY_MINUTES, 60),
    },
  },
};

export default config;
