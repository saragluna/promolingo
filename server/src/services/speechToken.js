import { DefaultAzureCredential } from '@azure/identity';
import { config } from '../config.js';

const TOKEN_REUSE_SECONDS = 9 * 60;
const AZURE_COGNITIVE_SCOPE = 'https://cognitiveservices.azure.com/.default';
const EXPIRY_SAFETY_SECONDS = 60;
let requestImpl = globalThis.fetch;
let credentialImpl = null;
let defaultCredentialImpl = null;
let entraTokenCache = null;
let entraTokenRequest = null;

export class SpeechTokenError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'SpeechTokenError';
    this.status = status;
  }
}

function tokenEndpoint(endpoint) {
  try {
    const base = endpoint.endsWith('/') ? endpoint : `${endpoint}/`;
    return new URL('sts/v1.0/issueToken', base).toString();
  } catch {
    throw new SpeechTokenError('Azure Speech endpoint is invalid', 503);
  }
}

async function issueKeyToken(endpoint, apiKey, fetchImpl) {
  if (!endpoint) {
    throw new SpeechTokenError('Azure Speech is not configured', 503);
  }

  let response;
  try {
    response = await fetchImpl(tokenEndpoint(endpoint), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Ocp-Apim-Subscription-Key': apiKey,
      },
    });
  } catch {
    throw new SpeechTokenError('Unable to reach Azure Speech');
  }

  if (!response.ok) {
    throw new SpeechTokenError('Azure Speech rejected the token request');
  }

  const token = (await response.text()).trim();
  if (!token) {
    throw new SpeechTokenError('Azure Speech returned an empty token');
  }

  return { token, expiresInSeconds: TOKEN_REUSE_SECONDS };
}

async function issueEntraToken(resourceId, credential) {
  let accessToken;
  try {
    accessToken = await credential.getToken(AZURE_COGNITIVE_SCOPE);
  } catch {
    throw new SpeechTokenError('Azure Speech OAuth authentication failed');
  }

  if (!accessToken?.token) {
    throw new SpeechTokenError('Azure Speech OAuth returned an empty token');
  }

  const remainingSeconds = accessToken.expiresOnTimestamp
    ? Math.floor((accessToken.expiresOnTimestamp - Date.now()) / 1000) - EXPIRY_SAFETY_SECONDS
    : TOKEN_REUSE_SECONDS;

  return {
    token: `aad#${resourceId}#${accessToken.token}`,
    expiresInSeconds: Math.max(1, remainingSeconds),
  };
}

function cachedAuthorization(cache) {
  const remainingSeconds = Math.floor((cache.expiresAt - Date.now()) / 1000);
  if (remainingSeconds < 1) return null;
  return { token: cache.token, expiresInSeconds: remainingSeconds };
}

async function issueCachedEntraToken(resourceId, credential) {
  if (
    entraTokenCache?.resourceId === resourceId &&
    entraTokenCache.credential === credential
  ) {
    const authorization = cachedAuthorization(entraTokenCache);
    if (authorization) return authorization;
    entraTokenCache = null;
  }

  if (
    entraTokenRequest?.resourceId === resourceId &&
    entraTokenRequest.credential === credential
  ) {
    return entraTokenRequest.promise;
  }

  const request = issueEntraToken(resourceId, credential).then((authorization) => {
    entraTokenCache = {
      resourceId,
      credential,
      token: authorization.token,
      expiresAt: Date.now() + authorization.expiresInSeconds * 1000,
    };
    return authorization;
  });
  entraTokenRequest = { resourceId, credential, promise: request };

  try {
    return await request;
  } finally {
    if (entraTokenRequest?.promise === request) entraTokenRequest = null;
  }
}

export async function issueSpeechToken({
  speechConfig = config.speech,
  fetchImpl = requestImpl,
  credential = credentialImpl,
} = {}) {
  const { endpoint, apiKey, resourceId, region, languages } = speechConfig;

  if (!region || !Array.isArray(languages) || languages.length === 0) {
    throw new SpeechTokenError('Azure Speech is not configured', 503);
  }

  // Prefer keyless OAuth whenever a resource ID is configured. This avoids
  // accidentally trying a disabled key when both values are present.
  const authorization = resourceId
    ? await issueCachedEntraToken(
        resourceId,
        credential || (defaultCredentialImpl ||= new DefaultAzureCredential()),
      )
    : apiKey
      ? await issueKeyToken(endpoint, apiKey, fetchImpl)
      : null;

  if (!authorization) {
    throw new SpeechTokenError('Azure Speech is not configured', 503);
  }

  return {
    ...authorization,
    region,
    languages,
  };
}

export function setSpeechTokenFetchForTesting(fetchImpl) {
  requestImpl = fetchImpl || globalThis.fetch;
}

export function setSpeechCredentialForTesting(credential) {
  credentialImpl = credential || null;
  entraTokenCache = null;
  entraTokenRequest = null;
}
