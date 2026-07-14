// Thin wrapper around Azure AI Foundry (Azure OpenAI) image generation.
//
// The poster use case is "given 1-5 reference photos + a text prompt, produce a
// single stylised poster". This maps directly onto the `gpt-image-1` model's
// image *edits* capability, which accepts multiple reference images plus a
// prompt and returns a newly composed image. That makes it the best fit among
// the Azure AI Foundry image models (gpt-image-1 supports multi-image input and
// editing, whereas DALL-E 3 only supports text-to-image generation).
import { AzureOpenAI } from 'openai';
import { toFile } from 'openai/uploads';
import { DefaultAzureCredential, getBearerTokenProvider } from '@azure/identity';
import { config } from '../config.js';
import { log, logError } from './logger.js';

const AZURE_COGNITIVE_SCOPE = 'https://cognitiveservices.azure.com/.default';

let cachedClient = null;

function createClient() {
  const { endpoint, apiKey, apiVersion, imageDeployment } = config.azureOpenAI;

  if (!endpoint) {
    throw new Error('AZURE_OPENAI_ENDPOINT is not configured.');
  }

  log(
    `Initializing Azure AI Foundry client: deployment=${imageDeployment}, apiVersion=${apiVersion}, auth=${apiKey ? 'api-key' : 'entra-id'}`,
  );

  const options = {
    endpoint,
    apiVersion,
    deployment: imageDeployment,
  };

  if (apiKey) {
    // API-key authentication.
    options.apiKey = apiKey;
  } else {
    // Keyless authentication via Microsoft Entra ID (managed identity, az login, ...).
    const credential = new DefaultAzureCredential();
    options.azureADTokenProvider = getBearerTokenProvider(credential, AZURE_COGNITIVE_SCOPE);
  }

  return new AzureOpenAI(options);
}

function getClient() {
  if (!cachedClient) {
    cachedClient = createClient();
  }
  return cachedClient;
}

// Allow tests to inject a fake client.
export function setClientForTesting(client) {
  cachedClient = client;
}

/**
 * Generate a poster image from reference photos and a descriptive prompt.
 *
 * @param {Array<{buffer: Buffer, originalname: string, mimetype: string}>} images
 * @param {string} prompt - Fully composed prompt describing the desired poster.
 * @returns {Promise<{buffer: Buffer, contentType: string}>}
 */
export async function generatePoster(images, prompt) {
  const client = getClient();
  const startedAt = process.hrtime.bigint();

  log(
    `Azure AI Foundry image edit starting: deployment=${config.azureOpenAI.imageDeployment}, images=${images.length}, size=${config.image.size}, quality=${config.image.quality}`,
  );

  const imageFiles = await Promise.all(
    images.map((file, index) =>
      toFile(file.buffer, file.originalname || `reference-${index}.png`, {
        type: file.mimetype || 'image/png',
      })
    )
  );

  let response;
  try {
    response = await client.images.edit({
      model: config.azureOpenAI.imageDeployment,
      image: imageFiles,
      prompt,
      size: config.image.size,
      quality: config.image.quality,
      n: 1,
    });
  } catch (err) {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    logError(`Azure AI Foundry image edit failed after ${durationMs.toFixed(1)}ms:`, err);
    throw err;
  }

  const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;

  const result = response?.data?.[0];
  if (!result?.b64_json) {
    logError(`Azure AI Foundry image edit returned no image after ${durationMs.toFixed(1)}ms.`);
    throw new Error('Azure AI Foundry did not return an image.');
  }

  const buffer = Buffer.from(result.b64_json, 'base64');
  log(`Azure AI Foundry image edit completed: ${buffer.length} bytes in ${durationMs.toFixed(1)}ms.`);

  return {
    buffer,
    contentType: 'image/png',
  };
}

export default { generatePoster, setClientForTesting };
