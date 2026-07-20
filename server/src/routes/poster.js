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
    const { buffer, contentType, review } = await generateAndReviewPoster(images, generationPrompt, {
      sessionKey: req.get('X-PromoLingo-Client-Id'),
    });
    const { key, url } = await saveImage(buffer, { contentType });

    log(`Poster generation completed: storageKey=${key}, contentType=${contentType}, bytes=${buffer.length}`);

    // When the review agent rejects the poster, "ban" it: hide the generated
    // image and return a rejected placeholder instead. `meetsRequirements` is
    // null when the review agent was unavailable, which is not a rejection.
    const rejected = review ? review.meetsRequirements === false : false;
    const imageUrl = rejected
      ? absoluteUrl(req, '/review-assets/rejected-placeholder.png')
      : absoluteUrl(req, url);

    if (rejected) {
      log(`Poster rejected by review: storageKey=${key}, issues=${review.issues.length}`);
    }

    res.status(201).json({
      imageUrl,
      storageKey: key,
      prompt: generationPrompt,
      reasoningEnabled: config.image.reasoningEnabled,
      review,
      rejected,
    });
  } catch (err) {
    next(err);
  }
});

export default posterRouter;
