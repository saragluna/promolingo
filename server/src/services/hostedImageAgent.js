import { DefaultAzureCredential, getBearerTokenProvider } from '@azure/identity';
import { config } from '../config.js';

const FOUNDRY_SCOPE = 'https://ai.azure.com/.default';
let fetchImpl = globalThis.fetch;
let tokenProviderImpl = null;
let defaultTokenProvider = null;
const DEFAULT_SESSION_KEY = '__shared__';
const SESSION_CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_SESSION_CACHE_ENTRIES = 1000;
const BROWSER_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const cachedAgentSessions = new Map();

export class HostedImageAgentError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'HostedImageAgentError';
    this.status = status;
  }
}

function invocationUrl(endpoint, apiVersion, sessionId) {
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    throw new HostedImageAgentError('The Foundry image agent endpoint is invalid.', 503);
  }
  if (apiVersion && !url.searchParams.has('api-version')) {
    url.searchParams.set('api-version', apiVersion);
  }
  if (sessionId) {
    url.searchParams.set('agent_session_id', sessionId);
  }
  return url.toString();
}

function normalizedSessionKey(sessionKey) {
  return typeof sessionKey === 'string' && BROWSER_ID_PATTERN.test(sessionKey.trim())
    ? sessionKey.trim().toLowerCase()
    : DEFAULT_SESSION_KEY;
}

function pruneExpiredSessions(now = Date.now()) {
  for (const [key, entry] of cachedAgentSessions) {
    if (entry.expiresAt <= now) {
      cachedAgentSessions.delete(key);
    }
  }
}

function makeRoomForSession() {
  while (cachedAgentSessions.size >= MAX_SESSION_CACHE_ENTRIES) {
    cachedAgentSessions.delete(cachedAgentSessions.keys().next().value);
  }
}

function cachedAgentSession(sessionKey) {
  const now = Date.now();
  pruneExpiredSessions(now);
  const entry = cachedAgentSessions.get(sessionKey);
  if (!entry) return null;

  // Refresh both the TTL and Map insertion order so capacity eviction behaves
  // like a small least-recently-used cache.
  cachedAgentSessions.delete(sessionKey);
  cachedAgentSessions.set(sessionKey, {
    sessionId: entry.sessionId,
    expiresAt: now + SESSION_CACHE_TTL_MS,
  });
  return entry.sessionId;
}

function captureAgentSession(response, sessionKey) {
  const sessionId = response.headers.get('x-agent-session-id')?.trim();
  if (sessionId && sessionId.length <= 1024) {
    pruneExpiredSessions();
    cachedAgentSessions.delete(sessionKey);
    makeRoomForSession();
    cachedAgentSessions.set(sessionKey, {
      sessionId,
      expiresAt: Date.now() + SESSION_CACHE_TTL_MS,
    });
  }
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
  const sessionKey = normalizedSessionKey(options.sessionKey);
  const agentSessionId = cachedAgentSession(sessionKey);
  try {
    response = await fetchImpl(invocationUrl(endpoint, apiVersion, agentSessionId), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authorizationToken}`,
        'Content-Type': 'application/json',
        'Foundry-Features': 'HostedAgents=V1Preview',
      },
      body: JSON.stringify(requestBody(images, prompt, options)),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new HostedImageAgentError(
        'The Foundry image agent did not finish before the request timeout.',
        504,
      );
    }
    throw new HostedImageAgentError('Unable to reach the Foundry image agent.');
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload?.error?.message || 'The Foundry image agent rejected the request.';
    throw new HostedImageAgentError(message, response.status >= 500 ? 502 : response.status);
  }

  captureAgentSession(response, sessionKey);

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
  cachedAgentSessions.clear();
}

export default { generateWithHostedImageAgent, setHostedImageAgentTransportForTesting };
