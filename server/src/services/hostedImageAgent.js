import { DefaultAzureCredential, getBearerTokenProvider } from '@azure/identity';
import { config } from '../config.js';

const FOUNDRY_SCOPE = 'https://ai.azure.com/.default';
let fetchImpl = globalThis.fetch;
let tokenProviderImpl = null;
let defaultTokenProvider = null;

export class HostedImageAgentError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'HostedImageAgentError';
    this.status = status;
  }
}

function invocationUrl(endpoint, apiVersion) {
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    throw new HostedImageAgentError('The Foundry image agent endpoint is invalid.', 503);
  }
  if (apiVersion && !url.searchParams.has('api-version')) {
    url.searchParams.set('api-version', apiVersion);
  }
  return url.toString();
}

function tokenProvider() {
  if (tokenProviderImpl) return tokenProviderImpl;
  if (!defaultTokenProvider) {
    defaultTokenProvider = getBearerTokenProvider(new DefaultAzureCredential(), FOUNDRY_SCOPE);
  }
  return defaultTokenProvider;
}

function requestBody(images, prompt, { size, quality }) {
  return {
    prompt,
    size,
    quality,
    images: images.map((image, index) => ({
      filename: image.originalname || `reference-${index + 1}.png`,
      contentType: image.mimetype || 'image/png',
      data: image.buffer.toString('base64'),
    })),
  };
}

export async function generateWithHostedImageAgent(images, prompt, options = {}) {
  const { endpoint, apiVersion, timeoutMs } = config.hostedImageAgent;
  if (!endpoint) {
    throw new HostedImageAgentError('FOUNDRY_IMAGE_AGENT_ENDPOINT is not configured.', 503);
  }

  let authorizationToken;
  try {
    authorizationToken = await tokenProvider()();
  } catch {
    throw new HostedImageAgentError('Unable to authenticate with the Foundry image agent.', 503);
  }
  if (!authorizationToken) {
    throw new HostedImageAgentError('Foundry image agent authentication returned no token.', 503);
  }

  let response;
  try {
    response = await fetchImpl(invocationUrl(endpoint, apiVersion), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authorizationToken}`,
        'Content-Type': 'application/json',
        'Foundry-Features': 'HostedAgents=V1Preview',
      },
      body: JSON.stringify(requestBody(images, prompt, options)),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new HostedImageAgentError('Unable to reach the Foundry image agent.');
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload?.error?.message || 'The Foundry image agent rejected the request.';
    throw new HostedImageAgentError(message, response.status >= 500 ? 502 : response.status);
  }

  const encoded = payload?.image?.data;
  const contentType = payload?.image?.contentType;
  if (typeof encoded !== 'string' || !encoded || typeof contentType !== 'string') {
    throw new HostedImageAgentError('The Foundry image agent returned an invalid response.');
  }

  return { buffer: Buffer.from(encoded, 'base64'), contentType };
}

export function setHostedImageAgentTransportForTesting({ fetch, tokenProvider: provider } = {}) {
  fetchImpl = fetch || globalThis.fetch;
  tokenProviderImpl = provider || null;
  defaultTokenProvider = null;
}

export default { generateWithHostedImageAgent, setHostedImageAgentTransportForTesting };
