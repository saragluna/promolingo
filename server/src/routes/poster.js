import { Router } from 'express';
import multer from 'multer';
import { config } from '../config.js';
import { generatePoster } from '../services/foundryClient.js';
import { saveImage } from '../services/storage.js';
import { buildPosterPrompt, isAllowedStyle, listStyles } from '../services/prompt.js';

const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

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

// Turn a possibly-relative storage URL into an absolute, downloadable link.
function absoluteUrl(req, url) {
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
    const images = req.files || [];

    if (images.length < config.upload.minFiles) {
      throw new HttpError(400, 'Please upload at least one image.');
    }
    if (images.length > config.upload.maxFiles) {
      throw new HttpError(400, `Please upload at most ${config.upload.maxFiles} images.`);
    }

    const { style, prompt, restaurantName, additionalDetails } = req.body || {};

    if (style && !isAllowedStyle(style)) {
      throw new HttpError(
        400,
        `Unsupported style "${style}". Allowed styles: ${listStyles().join(', ')}.`
      );
    }

    const composedPrompt = buildPosterPrompt({ style, prompt, restaurantName, additionalDetails });

    const { buffer, contentType } = await generatePoster(images, composedPrompt);
    const { key, url } = await saveImage(buffer, { contentType });

    res.status(201).json({
      imageUrl: absoluteUrl(req, url),
      storageKey: key,
      prompt: composedPrompt,
    });
  } catch (err) {
    next(err);
  }
});

export default posterRouter;
