import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.REVIEW_WORKFLOW_URL = 'http://127.0.0.1:3003/invoke';

const { config } = await import('../src/config.js');
const { setReviewWorkflowTransportForTesting } = await import(
  '../src/services/reviewWorkflowClient.js'
);
const { generateAndReviewPoster } = await import('../src/services/reviewedGeneration.js');

const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const IMAGES = [{ buffer: Buffer.from('reference'), mimetype: 'image/jpeg', originalname: 'r.jpg' }];

function workflowResponse(rejected) {
  return new Response(
    JSON.stringify({
      image: { data: PNG_BASE64, contentType: 'image/png' },
      review: rejected
        ? { meetsRequirements: false, issues: [{ category: 'text_fidelity', detail: 'garbled', severity: 'high' }], summary: 'bad' }
        : { meetsRequirements: true, issues: [], summary: 'ok' },
      rejected,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

afterEach(() => {
  config.reviewWorkflow.enabled = false;
  setReviewWorkflowTransportForTesting();
});

test('delegates to the workflow and returns its verdict when enabled', async () => {
  config.reviewWorkflow.enabled = true;
  setReviewWorkflowTransportForTesting({ fetch: async () => workflowResponse(false) });

  const result = await generateAndReviewPoster(IMAGES, 'Create a poster');
  assert.deepEqual(result.buffer, Buffer.from(PNG_BASE64, 'base64'));
  assert.equal(result.rejected, false);
  assert.equal(result.review.meetsRequirements, true);
});

test('propagates the rejected flag from the workflow', async () => {
  config.reviewWorkflow.enabled = true;
  setReviewWorkflowTransportForTesting({ fetch: async () => workflowResponse(true) });

  const result = await generateAndReviewPoster(IMAGES, 'Create a poster');
  assert.equal(result.rejected, true);
  assert.equal(result.review.meetsRequirements, false);
  assert.equal(result.review.issues[0].category, 'text_fidelity');
});
