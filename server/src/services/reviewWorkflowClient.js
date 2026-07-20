// Client for the Python Agent Framework review workflow (agents/review-workflow).
//
// The workflow owns the model-facing generate -> compliance review -> regenerate
// pipeline. This Node backend sends it the composed prompt and reference images,
// and receives the final generated image plus a structured review verdict that
// reports whether it is compliant and whether it was regenerated.
import { config } from '../config.js';

let fetchImpl = globalThis.fetch;

export class ReviewWorkflowError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'ReviewWorkflowError';
    this.status = status;
  }
}

function requestBody(images, prompt, { size, quality, language }) {
  return {
    prompt,
    size,
    quality,
    ...(language ? { language } : {}),
    images: images.map((image) => ({
      contentType: image.mimetype || image.contentType || 'image/png',
      data: image.buffer.toString('base64'),
    })),
  };
}

/**
 * Run the generate -> review workflow for a set of reference images and a prompt.
 *
 * @param {Array<{buffer: Buffer, mimetype?: string}>} images
 * @param {string} prompt
 * @param {{size: string, quality: string, language?: string}} options
 * @returns {Promise<{buffer: Buffer, contentType: string, review: object, regenerated: boolean}>}
 */
export async function runReviewWorkflow(images, prompt, options = {}) {
  const { url, timeoutMs } = config.reviewWorkflow;
  if (!url) {
    throw new ReviewWorkflowError('REVIEW_WORKFLOW_URL is not configured.', 503);
  }

  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody(images, prompt, options)),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new ReviewWorkflowError('Unable to reach the review workflow service.');
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload?.error || 'The review workflow rejected the request.';
    throw new ReviewWorkflowError(message, response.status >= 500 ? 502 : response.status);
  }

  const encoded = payload?.image?.data;
  const contentType = payload?.image?.contentType;
  if (typeof encoded !== 'string' || !encoded || typeof contentType !== 'string') {
    throw new ReviewWorkflowError('The review workflow returned an invalid response.');
  }

  const review = payload.review ?? null;
  return {
    buffer: Buffer.from(encoded, 'base64'),
    contentType,
    review,
    regenerated: review?.regenerated === true,
  };
}

export function setReviewWorkflowTransportForTesting({ fetch } = {}) {
  fetchImpl = fetch || globalThis.fetch;
}

export default { runReviewWorkflow, setReviewWorkflowTransportForTesting };
