import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'reasoning-test-'));
process.env.STORAGE_DRIVER = 'local';
process.env.LOCAL_STORAGE_DIR = tmpDir;
process.env.AZURE_OPENAI_ENDPOINT = 'https://example.openai.azure.com';
process.env.AZURE_OPENAI_API_KEY = 'test-key';
process.env.AZURE_OPENAI_REASONING_DEPLOYMENT = 'reasoning-model';
process.env.POSTER_REASONING_ENABLED = 'true';
process.env.POSTER_REASONING_EFFORT = 'high';

const { createApp } = await import('../src/app.js');
const { setClientForTesting } = await import('../src/services/foundryClient.js');

const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const REFINED_PROMPT = 'Refined poster prompt with a planned composition.';

let server;
let baseUrl;
let reasoningRequest;
let imageRequest;

before(async () => {
  setClientForTesting({
    responses: {
      create: async (request) => {
        reasoningRequest = request;
        return { output_text: REFINED_PROMPT };
      },
    },
    images: {
      edit: async (request) => {
        imageRequest = request;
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

test('reasoning mode refines the prompt before image generation', async () => {
  const form = new FormData();
  form.append(
    'images',
    new Blob([Buffer.from(PNG_BASE64, 'base64')], { type: 'image/png' }),
    'restaurant.png',
  );
  form.set('restaurantName', 'Testaurant');

  const res = await fetch(`${baseUrl}/api/poster/generate`, { method: 'POST', body: form });
  assert.equal(res.status, 201);
  const body = await res.json();

  assert.equal(reasoningRequest.model, 'reasoning-model');
  assert.deepEqual(reasoningRequest.reasoning, { effort: 'high' });
  assert.match(reasoningRequest.input, /Testaurant/);
  assert.equal(imageRequest.prompt, REFINED_PROMPT);
  assert.equal(body.prompt, REFINED_PROMPT);
  assert.equal(body.reasoningEnabled, true);
});
