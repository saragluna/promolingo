import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Configure the app for local storage and a mocked Foundry client before the
// modules read their environment.
const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'menu-test-'));
process.env.STORAGE_DRIVER = 'local';
process.env.LOCAL_STORAGE_DIR = tmpDir;
process.env.AZURE_OPENAI_ENDPOINT = 'https://example.openai.azure.com';
process.env.AZURE_OPENAI_API_KEY = 'test-key';

const { createApp } = await import('../src/app.js');
const { setClientForTesting } = await import('../src/services/foundryClient.js');
const { setHostedImageAgentTransportForTesting } = await import(
  '../src/services/hostedImageAgent.js'
);
const { config } = await import('../src/config.js');

// 1x1 transparent PNG.
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

let server;
let baseUrl;
// When true, the mocked image client throws to simulate a model failure.
let failNextEdit = false;
const editRequests = [];

before(async () => {
  // Mock the Azure OpenAI image client so no real network call is made.
  setClientForTesting({
    images: {
      edit: async (request) => {
        if (failNextEdit) {
          throw new Error('simulated model failure');
        }
        editRequests.push(request);
        return { data: [{ b64_json: PNG_BASE64 }] };
      },
    },
  });

  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await fs.rm(tmpDir, { recursive: true, force: true });
});

function pngBlob() {
  return new Blob([Buffer.from(PNG_BASE64, 'base64')], { type: 'image/png' });
}

test('GET /api/menu/languages returns supported languages', async () => {
  const res = await fetch(`${baseUrl}/api/menu/languages`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(Array.isArray(body.languages));
  assert.ok(body.languages.some((language) => language.code === 'fr'));
});

test('POST /api/menu/translate requires an image', async () => {
  const form = new FormData();
  form.set('targetLanguage', 'fr');
  const res = await fetch(`${baseUrl}/api/menu/translate`, { method: 'POST', body: form });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /upload a menu image/i);
});

test('POST /api/menu/translate requires a targetLanguage', async () => {
  const form = new FormData();
  form.append('image', pngBlob(), 'menu.png');
  const res = await fetch(`${baseUrl}/api/menu/translate`, { method: 'POST', body: form });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /at least one targetLanguage is required/i);
});

test('POST /api/menu/translate rejects unsupported target languages', async () => {
  const form = new FormData();
  form.append('image', pngBlob(), 'menu.png');
  form.set('targetLanguage', 'xx');
  const res = await fetch(`${baseUrl}/api/menu/translate`, { method: 'POST', body: form });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /Unsupported targetLanguage/i);
});

test('POST /api/menu/translate rejects an unsupported language within a list', async () => {
  const form = new FormData();
  form.append('image', pngBlob(), 'menu.png');
  form.set('targetLanguages', 'fr,xx,es');
  const res = await fetch(`${baseUrl}/api/menu/translate`, { method: 'POST', body: form });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /Unsupported targetLanguage "xx"/i);
});

test('POST /api/menu/translate rejects too many target languages', async () => {
  const form = new FormData();
  form.append('image', pngBlob(), 'menu.png');
  // Six distinct languages exceeds the default limit of five.
  form.set('targetLanguages', 'fr,es,de,it,pt,nl');
  const res = await fetch(`${baseUrl}/api/menu/translate`, { method: 'POST', body: form });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /Too many target languages/i);
});

test('POST /api/menu/translate rejects non-image uploads', async () => {
  const form = new FormData();
  form.append('image', new Blob([Buffer.from('hello')], { type: 'text/plain' }), 'menu.txt');
  form.set('targetLanguage', 'fr');
  const res = await fetch(`${baseUrl}/api/menu/translate`, { method: 'POST', body: form });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /Unsupported image type/i);
});

test('POST /api/menu/translate returns a downloadable translated menu', async () => {
  const form = new FormData();
  form.append('image', pngBlob(), 'menu.png');
  form.set('targetLanguage', 'FR');

  const res = await fetch(`${baseUrl}/api/menu/translate`, { method: 'POST', body: form });
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.ok(Array.isArray(body.results), 'results should be an array');
  assert.equal(body.results.length, 1);
  const [result] = body.results;
  assert.ok(result.imageUrl, 'imageUrl should be present');
  assert.ok(result.storageKey, 'storageKey should be present');
  assert.equal(result.targetLanguage, 'fr');

  // The returned link must be downloadable.
  const download = await fetch(result.imageUrl);
  assert.equal(download.status, 200);
  const bytes = Buffer.from(await download.arrayBuffer());
  assert.ok(bytes.length > 0);
});

test('POST /api/menu/translate sends chat instructions and refinements to the image model', async () => {
  const form = new FormData();
  form.append('image', pngBlob(), 'menu.png');
  form.set('targetLanguage', 'fr');
  form.set('prompt', 'Use an elegant serif typeface.');
  form.set('refinement', 'Increase the heading contrast.');

  const res = await fetch(`${baseUrl}/api/menu/translate`, { method: 'POST', body: form });
  assert.equal(res.status, 201);

  const request = editRequests.at(-1);
  assert.match(request.prompt, /Use an elegant serif typeface\./);
  assert.match(request.prompt, /Increase the heading contrast\./);
});

test('POST /api/menu/translate rejects oversized chat instructions', async () => {
  const requestCount = editRequests.length;
  const form = new FormData();
  form.append('image', pngBlob(), 'menu.png');
  form.set('targetLanguage', 'fr');
  form.set('prompt', 'x'.repeat(4001));

  const res = await fetch(`${baseUrl}/api/menu/translate`, { method: 'POST', body: form });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /prompt must be at most 4000 characters/i);
  assert.equal(editRequests.length, requestCount, 'model must not be called for invalid input');
});

test('POST /api/menu/translate translates into multiple languages', async () => {
  const form = new FormData();
  form.append('image', pngBlob(), 'menu.png');
  form.set('targetLanguages', 'fr, ES, fr');

  const res = await fetch(`${baseUrl}/api/menu/translate`, { method: 'POST', body: form });
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.ok(Array.isArray(body.results), 'results should be an array');
  // Duplicate "fr" is collapsed, preserving requested order.
  assert.deepEqual(
    body.results.map((result) => result.targetLanguage),
    ['fr', 'es'],
  );
  for (const result of body.results) {
    assert.ok(result.imageUrl, 'imageUrl should be present');
    assert.ok(result.storageKey, 'storageKey should be present');
    const download = await fetch(result.imageUrl);
    assert.equal(download.status, 200);
  }
});

test('POST /api/menu/translate merges targetLanguage and targetLanguages', async () => {
  const form = new FormData();
  form.append('image', pngBlob(), 'menu.png');
  form.set('targetLanguages', 'fr,es');
  form.set('targetLanguage', 'de');

  const res = await fetch(`${baseUrl}/api/menu/translate`, { method: 'POST', body: form });
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.deepEqual(
    body.results.map((result) => result.targetLanguage),
    ['fr', 'es', 'de'],
  );
});

test('POST /api/menu/translate returns 502 when the model call fails', async () => {
  failNextEdit = true;
  try {
    const form = new FormData();
    form.append('image', pngBlob(), 'menu.png');
    form.set('targetLanguage', 'es');
    const res = await fetch(`${baseUrl}/api/menu/translate`, { method: 'POST', body: form });
    assert.equal(res.status, 502);
    const body = await res.json();
    assert.match(body.error, /model failed/i);
  } finally {
    failNextEdit = false;
  }
});

test('POST /api/menu/translate preserves hosted agent timeout details', async () => {
  const originalEndpoint = config.hostedImageAgent.endpoint;
  config.image.provider = 'hosted-agent';
  config.hostedImageAgent.endpoint =
    'https://example.services.ai.azure.com/api/projects/demo/agents/image/endpoint/protocols/invocations';
  setHostedImageAgentTransportForTesting({
    tokenProvider: async () => 'entra-token',
    fetch: async () => {
      const error = new Error('timed out');
      error.name = 'TimeoutError';
      throw error;
    },
  });

  try {
    const form = new FormData();
    form.append('image', pngBlob(), 'menu.png');
    form.set('targetLanguage', 'fr');
    const res = await fetch(`${baseUrl}/api/menu/translate`, { method: 'POST', body: form });
    assert.equal(res.status, 504);
    const body = await res.json();
    assert.match(body.error, /did not finish before the request timeout/i);
  } finally {
    config.image.provider = 'direct';
    config.hostedImageAgent.endpoint = originalEndpoint;
    setHostedImageAgentTransportForTesting();
  }
});
