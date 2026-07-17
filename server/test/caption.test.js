import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'caption-test-'));
process.env.STORAGE_DRIVER = 'local';
process.env.LOCAL_STORAGE_DIR = tmpDir;
process.env.AZURE_OPENAI_ENDPOINT = 'https://example.openai.azure.com';
process.env.AZURE_OPENAI_API_KEY = 'test-key';
process.env.AZURE_OPENAI_CHAT_DEPLOYMENT = 'gpt-5-mini';

const { createApp } = await import('../src/app.js');
const { setClientForTesting } = await import('../src/services/foundryClient.js');

let server;
let baseUrl;
let captionRequest;
let captionResponse;

before(async () => {
  setClientForTesting({
    responses: {
      create: async (request) => {
        captionRequest = request;
        return { output_text: captionResponse };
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

async function postCaption(body) {
  return fetch(`${baseUrl}/api/caption`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('generates a caption from structured fields', async () => {
  captionResponse = JSON.stringify({
    text: 'Weekend dumplings are calling!',
    hashtags: ['#Dumplings', ' dim sum '],
  });

  const res = await postCaption({
    platform: 'X',
    restaurantName: 'Lotus Table',
    headline: 'Weekend Dim Sum',
    offer: '20% off',
    language: 'English',
    audience: 'Local diners',
    extraNotes: 'Playful tone',
  });

  assert.equal(res.status, 200);
  const body = await res.json();

  assert.equal(captionRequest.model, 'gpt-5-mini');
  assert.deepEqual(captionRequest.reasoning, { effort: 'low' });
  assert.match(captionRequest.input, /Lotus Table/);
  assert.match(captionRequest.instructions, /English/);
  assert.equal(body.text, 'Weekend dumplings are calling!');
  // Hashtags are normalized: leading '#' and spaces stripped.
  assert.deepEqual(body.hashtags, ['Dumplings', 'dimsum']);
});

test('falls back to plain text when the model returns non-JSON', async () => {
  captionResponse = 'Just a plain caption with no JSON.';

  const res = await postCaption({ restaurantName: 'Lotus Table' });
  assert.equal(res.status, 200);
  const body = await res.json();

  assert.equal(body.text, 'Just a plain caption with no JSON.');
  assert.deepEqual(body.hashtags, []);
});

test('rejects requests missing restaurant name and headline', async () => {
  const res = await postCaption({ offer: '20% off' });
  assert.equal(res.status, 400);
});

test('rejects unsupported platforms', async () => {
  const res = await postCaption({ platform: 'Instagram', restaurantName: 'Lotus Table' });
  assert.equal(res.status, 400);
});
