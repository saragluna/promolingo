import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.REVIEW_WORKFLOW_URL = 'http://127.0.0.1:3003/invoke';

const { runReviewWorkflow, setReviewWorkflowTransportForTesting, ReviewWorkflowError } =
  await import('../src/services/reviewWorkflowClient.js');

const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const IMAGES = [{ buffer: Buffer.from('reference'), mimetype: 'image/jpeg' }];

afterEach(() => {
  setReviewWorkflowTransportForTesting();
});

test('workflow client sends prompt and base64 images, returns image + verdict', async () => {
  let request;
  setReviewWorkflowTransportForTesting({
    fetch: async (url, options) => {
      request = { url, options };
      return new Response(
        JSON.stringify({
          image: { data: PNG_BASE64, contentType: 'image/png' },
          review: {
            compliant: true,
            issues: [{ category: 'religion', detail: '使用了宗教符号', severity: 'high' }],
            attempts: 2,
            regenerated: true,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });

  const result = await runReviewWorkflow(IMAGES, 'Create a poster', {
    size: '1024x1024',
    quality: 'low',
    language: 'zh-CN',
  });

  assert.match(request.url, /\/invoke$/);
  const body = JSON.parse(request.options.body);
  assert.equal(body.prompt, 'Create a poster');
  assert.equal(body.size, '1024x1024');
  assert.equal(body.language, 'zh-CN');
  assert.equal(body.images[0].data, Buffer.from('reference').toString('base64'));
  assert.equal(body.images[0].contentType, 'image/jpeg');

  assert.deepEqual(result.buffer, Buffer.from(PNG_BASE64, 'base64'));
  assert.equal(result.contentType, 'image/png');
  assert.equal(result.regenerated, true);
  assert.equal(result.review.compliant, true);
  assert.equal(result.review.attempts, 2);
  assert.equal(result.review.issues[0].category, 'religion');
  assert.equal(result.review.issues[0].detail, '使用了宗教符号');
});

test('workflow client normalizes upstream errors', async () => {
  setReviewWorkflowTransportForTesting({
    fetch: async () =>
      new Response(JSON.stringify({ error: 'workflow boom' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      }),
  });

  await assert.rejects(
    runReviewWorkflow(IMAGES, 'Create a poster', { size: '1024x1024', quality: 'low' }),
    (err) => err instanceof ReviewWorkflowError && /workflow boom/.test(err.message),
  );
});
