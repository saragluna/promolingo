// Poster generation orchestration.
//
// When the review workflow is enabled, generation and review are delegated to
// the Python Agent Framework workflow (agents/review-workflow), which returns
// the generated image, a structured review verdict, and a `rejected` flag.
//
// When it is disabled, this falls back to direct generation (no review), so the
// poster endpoint keeps working without the workflow service.
import { config } from '../config.js';
import { generatePoster } from './foundryClient.js';
import { runReviewWorkflow, ReviewWorkflowError } from './reviewWorkflowClient.js';
import { log, logError } from './logger.js';

/**
 * Generate a poster and, when the review workflow is enabled, review it.
 *
 * @param {Array<{buffer: Buffer, mimetype?: string}>} images
 * @param {string} prompt
 * @returns {Promise<{buffer: Buffer, contentType: string, review: object|null, rejected: boolean}>}
 */
export async function generateAndReviewPoster(images, prompt, { sessionKey } = {}) {
  if (!config.reviewWorkflow.enabled) {
    const generated = await generatePoster(images, prompt, { sessionKey });
    return { ...generated, review: null, rejected: false };
  }

  const startedAt = process.hrtime.bigint();
  try {
    const result = await runReviewWorkflow(images, prompt, {
      size: config.image.size,
      quality: config.image.quality,
    });
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    log(
      `Review workflow completed in ${durationMs.toFixed(1)}ms: rejected=${result.rejected}, bytes=${result.buffer.length}`,
    );
    return result;
  } catch (err) {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    logError(`Review workflow failed after ${durationMs.toFixed(1)}ms:`, err);
    // If the workflow is unavailable, fall back to plain generation so a poster
    // is still produced; mark the review as unavailable rather than rejecting.
    const generated = await generatePoster(images, prompt, { sessionKey });
    return {
      ...generated,
      review: {
        meetsRequirements: null,
        issues: [],
        summary: '',
        error: err instanceof ReviewWorkflowError ? err.message : 'Image review was unavailable.',
      },
      rejected: false,
    };
  }
}

export default { generateAndReviewPoster };
