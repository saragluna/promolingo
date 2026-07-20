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

function workflowResponse(regenerated) {
  return new Response(
    JSON.stringify({
      image: { data: PNG_BASE64, contentType: 'image/png' },
      review: regenerated
        ? {
            compliant: true,
            issues: [{ category: 'religion', detail: 'reason text', severity: 'high' }],
            attempts: 2,
            regenerated: true,
          }
        : { compliant: true, issues: [], attempts: 1, regenerated: false },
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
  assert.equal(result.regenerated, false);
  assert.equal(result.review.compliant, true);
  assert.equal(result.review.attempts, 1);
});

test('propagates the regenerated flag and reason from the workflow', async () => {
  config.reviewWorkflow.enabled = true;
  let request;
  setReviewWorkflowTransportForTesting({
    fetch: async (url, options) => {
      request = { url, options };
      return workflowResponse(true);
    },
  });

  const result = await generateAndReviewPoster(IMAGES, 'Create a poster', { language: 'zh-CN' });
  assert.equal(result.regenerated, true);
  assert.equal(result.review.compliant, true);
  assert.equal(result.review.attempts, 2);
  assert.equal(result.review.issues[0].category, 'religion');
  assert.equal(JSON.parse(request.options.body).language, 'zh-CN');
});
