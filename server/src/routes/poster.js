import { Router } from 'express';
import multer from 'multer';
import { config } from '../config.js';
import { refinePosterPrompt } from '../services/foundryClient.js';
import { generateAndReviewPoster } from '../services/reviewedGeneration.js';
import { saveImage } from '../services/storage.js';
import { buildPosterPrompt, isAllowedStyle, listStyles } from '../services/prompt.js';
import { log } from '../services/logger.js';

export const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: config.upload.maxFiles,
    fileSize: config.upload.maxFileSizeBytes,
  },
  fileFilter(req, file, cb) {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new HttpError(400, `Unsupported image type: ${file.mimetype}. Allowed: PNG, JPEG, WEBP.`));
    }
  },
});

// Small helper error carrying an HTTP status code.
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Wrap multer so its errors become JSON responses instead of crashing the app.
function uploadImages(req, res, next) {
  upload.array('images', config.upload.maxFiles)(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new HttpError(400, 'One of the images exceeds the maximum allowed size.'));
      }
      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
        return next(new HttpError(400, `You may upload at most ${config.upload.maxFiles} images.`));
      }
      return next(new HttpError(400, err.message));
    }
    return next(err);
  });
}

// Coerce a multipart/form field (which may arrive as a string or, if the field
// is repeated, an array) into a single trimmed string.
export function fieldToString(value) {
  if (Array.isArray(value)) {
    value = value[0];
  }
  return typeof value === 'string' ? value.trim() : '';
}

// Coerce a multipart/form field into a list of trimmed, non-empty strings.
// The field may arrive as a single string, a comma-separated string, or (when
// the field is repeated) an array of strings.
export function fieldToStringArray(value) {
  const values = Array.isArray(value) ? value : [value];
  return values
    .flatMap((entry) => (typeof entry === 'string' ? entry.split(',') : []))
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

// Turn a possibly-relative storage URL into an absolute, downloadable link.
export function absoluteUrl(req, url) {
  if (/^https?:\/\//i.test(url)) {
    return url;
  }
  return `${req.protocol}://${req.get('host')}${url}`;
}

export const posterRouter = Router();

posterRouter.get('/styles', (req, res) => {
  res.json({ styles: listStyles() });
});

posterRouter.post('/generate', uploadImages, async (req, res, next) => {
  try {
    const images = Array.isArray(req.files) ? req.files : [];
    log(
      `Poster generation request received: images=${images.length}, types=${images.map((image) => image.mimetype).join(',') || 'none'}`,
    );

    if (images.length < config.upload.minFiles) {
      throw new HttpError(400, 'Please upload at least one image.');
    }
    if (images.length > config.upload.maxFiles) {
      throw new HttpError(400, `Please upload at most ${config.upload.maxFiles} images.`);
    }

    const body = req.body || {};
    const style = fieldToString(body.style);
    const prompt = fieldToString(body.prompt);
    const restaurantName = fieldToString(body.restaurantName);
    const additionalDetails = fieldToString(body.additionalDetails);
    const reviewLanguage = fieldToString(body.reviewLanguage);

    if (style && !isAllowedStyle(style)) {
      throw new HttpError(
        400,
        `Unsupported style "${style}". Allowed styles: ${listStyles().join(', ')}.`
      );
    }

    const composedPrompt = buildPosterPrompt({ style, prompt, restaurantName, additionalDetails });
    log(
      `Poster prompt composed: style=${style || 'default'}, restaurantNameProvided=${Boolean(restaurantName)}, customPromptProvided=${Boolean(prompt)}, additionalDetailsProvided=${Boolean(additionalDetails)}`,
    );

    const generationPrompt = config.image.reasoningEnabled
      ? await refinePosterPrompt(composedPrompt)
      : composedPrompt;
    const { buffer, contentType, review, regenerated } = await generateAndReviewPoster(
      images,
      generationPrompt,
      { sessionKey: req.get('X-PromoLingo-Client-Id'), language: reviewLanguage || undefined },
    );
    const { key, url } = await saveImage(buffer, { contentType });

    log(`Poster generation completed: storageKey=${key}, contentType=${contentType}, bytes=${buffer.length}`);

    // The compliance review may have triggered an automatic regeneration. We
    // always return the final image; when a regeneration happened we surface a
    // generic notice so the user knows a compliance review took place, without
    // exposing the specific flagged content.
    if (regenerated) {
      log(`Poster regenerated after compliance review: storageKey=${key}, attempts=${review?.attempts}`);
    }

    res.status(201).json({
      imageUrl: absoluteUrl(req, url),
      storageKey: key,
      prompt: generationPrompt,
      reasoningEnabled: config.image.reasoningEnabled,
      review,
      regenerated: Boolean(regenerated),
    });
  } catch (err) {
    next(err);
  }
});

export default posterRouter;
