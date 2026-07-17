import { Router } from 'express';
import { generateCaption } from '../services/foundryClient.js';
import { HttpError } from './poster.js';
import { log } from '../services/logger.js';

// Supported social platforms. Only X is enabled today; the list keeps the
// contract explicit so new platforms can be added deliberately.
export const ALLOWED_PLATFORMS = new Set(['X']);

function bodyToString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export const captionRouter = Router();

captionRouter.post('/', async (req, res, next) => {
  try {
    const body = req.body || {};

    const platform = bodyToString(body.platform) || 'X';
    if (!ALLOWED_PLATFORMS.has(platform)) {
      throw new HttpError(
        400,
        `Unsupported platform "${platform}". Allowed: ${[...ALLOWED_PLATFORMS].join(', ')}.`,
      );
    }

    const restaurantName = bodyToString(body.restaurantName);
    const headline = bodyToString(body.headline);
    const offer = bodyToString(body.offer);
    const language = bodyToString(body.language) || 'English';
    const audience = bodyToString(body.audience);
    const extraNotes = bodyToString(body.extraNotes);
    const previousCaption = bodyToString(body.previousCaption);
    const refinement = bodyToString(body.refinement);

    if (!restaurantName && !headline) {
      throw new HttpError(400, 'Provide at least a restaurant name or a headline.');
    }

    log(
      `Caption request received: platform=${platform}, language=${language}, restaurantNameProvided=${Boolean(restaurantName)}, headlineProvided=${Boolean(headline)}, refinementProvided=${Boolean(refinement)}`,
    );

    const { text, hashtags } = await generateCaption({
      platform,
      restaurantName,
      headline,
      offer,
      language,
      audience,
      extraNotes,
      previousCaption,
      refinement,
    });

    res.json({ text, hashtags });
  } catch (err) {
    next(err);
  }
});

export default captionRouter;
