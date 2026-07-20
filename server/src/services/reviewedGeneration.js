// Poster generation orchestration.
//
// When the review workflow is enabled, generation and review are delegated to
// the Python Agent Framework workflow (agents/review-workflow), which generates
// a poster, reviews it for compliance (ethnicity, religion, diversity &
// inclusion), and regenerates it when a problem is found. It returns the final
// image, a structured verdict, and whether a regeneration happened.
//
// When it is disabled, this falls back to direct generation (no review), so the
// poster endpoint keeps working without the workflow service.
import { config } from '../config.js';
import { generatePoster } from './foundryClient.js';
import { runReviewWorkflow, ReviewWorkflowError } from './reviewWorkflowClient.js';
import { log, logError } from './logger.js';

/**
 * Generate a poster and, when the review workflow is enabled, review it for
 * compliance and regenerate on problems.
 *
 * @param {Array<{buffer: Buffer, mimetype?: string}>} images
 * @param {string} prompt
 * @param {{sessionKey?: string, language?: string}} [options] `language` is a
 *   BCP-47 tag so the review reason is returned in the user's UI language.
 * @returns {Promise<{buffer: Buffer, contentType: string, review: object|null, regenerated: boolean}>}
 */
export async function generateAndReviewPoster(images, prompt, { sessionKey, language } = {}) {
  if (!config.reviewWorkflow.enabled) {
    const generated = await generatePoster(images, prompt, { sessionKey });
    return { ...generated, review: null, regenerated: false };
  }

  const startedAt = process.hrtime.bigint();
  try {
    const result = await runReviewWorkflow(images, prompt, {
      size: config.image.size,
      quality: config.image.quality,
      language,
    });
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    log(
      `Review workflow completed in ${durationMs.toFixed(1)}ms: compliant=${result.review?.compliant}, regenerated=${result.regenerated}, attempts=${result.review?.attempts}, bytes=${result.buffer.length}`,
    );
    return result;
  } catch (err) {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    logError(`Review workflow failed after ${durationMs.toFixed(1)}ms:`, err);
    // If the workflow is unavailable, fall back to plain generation so a poster
    // is still produced; mark the review as unavailable rather than blocking.
    const generated = await generatePoster(images, prompt, { sessionKey });
    return {
      ...generated,
      review: {
        compliant: null,
        issues: [],
        attempts: 0,
        regenerated: false,
        error: err instanceof ReviewWorkflowError ? err.message : 'Image review was unavailable.',
      },
      regenerated: false,
    };
  }
}

export default { generateAndReviewPoster };
