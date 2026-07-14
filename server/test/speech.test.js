import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.AZURE_SPEECH_ENDPOINT = 'https://speech.example.com/';
process.env.AZURE_SPEECH_KEY = '';
process.env.AZURE_SPEECH_RESOURCE_ID =
  '/subscriptions/test/resourceGroups/promolingo/providers/Microsoft.CognitiveServices/accounts/speech';
process.env.AZURE_SPEECH_REGION = 'japaneast';
process.env.AZURE_SPEECH_LANGUAGES =
  'ja-JP, en-US, zh-CN, ko-KR, fr-FR, de-DE, es-ES';

const { createApp } = await import('../src/app.js');
const {
  issueSpeechToken,
  setSpeechTokenFetchForTesting,
  setSpeechCredentialForTesting,
  SpeechTokenError,
} = await import('../src/services/speechToken.js');

let server;
let baseUrl;

before(async () => {
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

afterEach(() => {
  setSpeechTokenFetchForTesting();
  setSpeechCredentialForTesting();
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('GET /api/speech/token returns an OAuth token for browser Speech SDK', async () => {
  setSpeechCredentialForTesting({
    getToken: async (scope) => {
      assert.equal(scope, 'https://cognitiveservices.azure.com/.default');
      return {
        token: 'entra-token',
        expiresOnTimestamp: Date.now() + 60 * 60 * 1000,
      };
    },
  });

  const response = await fetch(`${baseUrl}/api/speech/token`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(
    body.token,
    'aad#/subscriptions/test/resourceGroups/promolingo/providers/Microsoft.CognitiveServices/accounts/speech#entra-token',
  );
  assert.equal(body.region, 'japaneast');
  assert.equal(body.recognitionEndpoint, undefined);
  assert.deepEqual(body.languages, ['ja-JP', 'en-US', 'zh-CN', 'ko-KR']);
  assert.ok(body.expiresInSeconds >= 3500 && body.expiresInSeconds <= 3540);
});

test('token service reuses a valid Entra token across requests', async () => {
  let getTokenCalls = 0;
  const credential = {
    getToken: async () => {
      getTokenCalls += 1;
      return {
        token: 'cached-entra-token',
        expiresOnTimestamp: Date.now() + 60 * 60 * 1000,
      };
    },
  };
  setSpeechCredentialForTesting(credential);

  const first = await issueSpeechToken();
  const second = await issueSpeechToken();

  assert.equal(getTokenCalls, 1);
  assert.equal(first.token, second.token);
  assert.ok(second.expiresInSeconds <= first.expiresInSeconds);
});

test('token service coalesces concurrent Entra token refreshes', async () => {
  let getTokenCalls = 0;
  let releaseToken;
  const tokenGate = new Promise((resolve) => {
    releaseToken = resolve;
  });
  setSpeechCredentialForTesting({
    getToken: async () => {
      getTokenCalls += 1;
      await tokenGate;
      return {
        token: 'shared-entra-token',
        expiresOnTimestamp: Date.now() + 60 * 60 * 1000,
      };
    },
  });

  const first = issueSpeechToken();
  const second = issueSpeechToken();
  await Promise.resolve();
  assert.equal(getTokenCalls, 1);
  releaseToken();

  const [firstResult, secondResult] = await Promise.all([first, second]);
  assert.equal(firstResult.token, secondResult.token);
});

test('GET /speech-debug/ serves the standalone browser harness', async () => {
  const response = await fetch(`${baseUrl}/speech-debug/`);
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/html/);
  assert.match(html, /PromoLingo Speech Debug/);
  assert.match(html, /jsbrowserpackageraw/);
  assert.match(html, /\/speech-debug\/speech-debug\.js/);
  assert.match(html, /id="azureSessionText"/);
  assert.match(html, /id="azureSignalText"/);
  assert.match(html, /id="microphoneSelect"/);
  assert.match(html, /id="refreshMicrophones"/);
  assert.match(html, /id="inputLevelBar"/);
});

test('GET /speech-debug/voice-input/index.js exposes the reusable controller', async () => {
  const response = await fetch(`${baseUrl}/speech-debug/voice-input/index.js`);
  const source = await response.text();

  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /javascript/);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.match(source, /VoiceInputController/);
});

test('token service rejects missing configuration without making a request', async () => {
  let called = false;
  await assert.rejects(
    issueSpeechToken({
      speechConfig: {
        endpoint: '',
        apiKey: '',
        resourceId: '',
        region: '',
        languages: [],
      },
      fetchImpl: async () => {
        called = true;
      },
    }),
    (error) => error instanceof SpeechTokenError && error.status === 503,
  );
  assert.equal(called, false);
});

test('token service hides upstream error details', async () => {
  await assert.rejects(
    issueSpeechToken({
      speechConfig: {
        endpoint: 'https://speech.example.com',
        apiKey: 'secret',
        resourceId: '',
        region: 'japaneast',
        languages: ['ja-JP'],
      },
      fetchImpl: async () => new Response('sensitive Azure response', { status: 401 }),
    }),
    (error) => {
      assert.equal(error.status, 502);
      assert.doesNotMatch(error.message, /sensitive|secret/i);
      return true;
    },
  );
});

test('token service rejects an empty Azure token', async () => {
  await assert.rejects(
    issueSpeechToken({
      speechConfig: {
        endpoint: 'https://speech.example.com',
        apiKey: 'secret',
        resourceId: '',
        region: 'japaneast',
        languages: ['ja-JP'],
      },
      fetchImpl: async () => new Response('  '),
    }),
    /empty token/i,
  );
});

test('OAuth is preferred when both a resource ID and a disabled key are configured', async () => {
  let keyEndpointCalled = false;
  const result = await issueSpeechToken({
    speechConfig: {
      endpoint: 'https://speech.example.com',
      apiKey: 'disabled-key',
      resourceId: '/subscriptions/test/resourceGroups/group/providers/Microsoft.CognitiveServices/accounts/speech',
      region: 'japaneast',
      languages: ['ja-JP'],
    },
    fetchImpl: async () => {
      keyEndpointCalled = true;
    },
    credential: {
      getToken: async () => ({ token: 'oauth-token' }),
    },
  });

  assert.equal(keyEndpointCalled, false);
  assert.match(result.token, /^aad#.*#oauth-token$/);
  assert.equal(result.expiresInSeconds, 540);
});

test('OAuth credential failures are normalized without leaking details', async () => {
  await assert.rejects(
    issueSpeechToken({
      speechConfig: {
        endpoint: 'https://speech.example.com',
        apiKey: '',
        resourceId: '/subscriptions/test/resourceGroups/group/providers/Microsoft.CognitiveServices/accounts/speech',
        region: 'japaneast',
        languages: ['ja-JP'],
      },
      credential: {
        getToken: async () => {
          throw new Error('secret tenant information');
        },
      },
    }),
    (error) => {
      assert.equal(error.status, 502);
      assert.match(error.message, /OAuth authentication failed/);
      assert.doesNotMatch(error.message, /secret tenant/i);
      return true;
    },
  );
});
