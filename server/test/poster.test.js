import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Configure the app for local storage and a mocked Foundry client before the
// modules read their environment.
const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'poster-test-'));
process.env.STORAGE_DRIVER = 'local';
process.env.LOCAL_STORAGE_DIR = tmpDir;
process.env.AZURE_OPENAI_ENDPOINT = 'https://example.openai.azure.com';
process.env.AZURE_OPENAI_API_KEY = 'test-key';

const { createApp } = await import('../src/app.js');
const { setClientForTesting } = await import('../src/services/foundryClient.js');

// 1x1 transparent PNG.
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

let server;
let baseUrl;

before(async () => {
  // Mock the Azure OpenAI image client so no real network call is made.
  setClientForTesting({
    images: {
      edit: async () => ({ data: [{ b64_json: PNG_BASE64 }] }),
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

test('GET /health returns ok', async () => {
  const res = await fetch(`${baseUrl}/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'ok' });
});

test('CORS allows the browser client ID header', async () => {
  const res = await fetch(`${baseUrl}/health`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'http://localhost:3000',
      'Access-Control-Request-Headers': 'x-promolingo-client-id',
    },
  });
  assert.equal(res.status, 204);
  assert.match(res.headers.get('access-control-allow-headers') || '', /X-PromoLingo-Client-Id/i);
});

test('GET /api/poster/styles returns available styles', async () => {
  const res = await fetch(`${baseUrl}/api/poster/styles`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(Array.isArray(body.styles));
  assert.ok(body.styles.includes('modern'));
});

test('POST /api/poster/generate requires at least one image', async () => {
  const form = new FormData();
  form.set('style', 'modern');
  const res = await fetch(`${baseUrl}/api/poster/generate`, { method: 'POST', body: form });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /at least one image/i);
});

test('POST /api/poster/generate rejects unsupported styles', async () => {
  const form = new FormData();
  form.append('images', new Blob([Buffer.from(PNG_BASE64, 'base64')], { type: 'image/png' }), 'a.png');
  form.set('style', 'not-a-style');
  const res = await fetch(`${baseUrl}/api/poster/generate`, { method: 'POST', body: form });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /Unsupported style/i);
});

test('POST /api/poster/generate returns a downloadable poster', async () => {
  const form = new FormData();
  form.append('images', new Blob([Buffer.from(PNG_BASE64, 'base64')], { type: 'image/png' }), 'a.png');
  form.set('style', 'modern');
  form.set('restaurantName', 'Testaurant');

  const res = await fetch(`${baseUrl}/api/poster/generate`, { method: 'POST', body: form });
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.ok(body.imageUrl, 'imageUrl should be present');
  assert.ok(body.storageKey, 'storageKey should be present');
  assert.match(body.prompt, /Testaurant/);
  assert.equal(body.reasoningEnabled, false);

  // The returned link must be downloadable.
  const download = await fetch(body.imageUrl);
  assert.equal(download.status, 200);
  const bytes = Buffer.from(await download.arrayBuffer());
  assert.ok(bytes.length > 0);
});

test('POST /api/poster/generate rejects non-image uploads', async () => {
  const form = new FormData();
  form.append('images', new Blob([Buffer.from('hello')], { type: 'text/plain' }), 'a.txt');
  const res = await fetch(`${baseUrl}/api/poster/generate`, { method: 'POST', body: form });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /Unsupported image type/i);
});
