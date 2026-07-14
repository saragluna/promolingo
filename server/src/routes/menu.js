import { Router } from 'express';
import multer from 'multer';
import { config } from '../config.js';
import { generatePoster } from '../services/foundryClient.js';
import { saveImage } from '../services/storage.js';
import {
  buildMenuTranslationPrompt,
  isSupportedLanguage,
  listLanguages,
  normalizeLanguage,
} from '../services/menu.js';
import { log } from '../services/logger.js';
import { HttpError, ALLOWED_MIME_TYPES, fieldToString, absoluteUrl } from './poster.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: 1,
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

// Wrap multer so its errors become JSON responses instead of crashing the app.
function uploadMenuImage(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new HttpError(400, 'The image exceeds the maximum allowed size.'));
      }
      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
        return next(new HttpError(400, 'You may upload at most one image.'));
      }
      return next(new HttpError(400, err.message));
    }
    return next(err);
  });
}

export const menuRouter = Router();

menuRouter.get('/languages', (req, res) => {
  res.json({ languages: listLanguages() });
});

menuRouter.post('/translate', uploadMenuImage, async (req, res, next) => {
  try {
    const image = req.file;
    const body = req.body || {};
    const targetLanguage = fieldToString(body.targetLanguage);

    log(
      `Menu translation request received: imageType=${image?.mimetype || 'none'}, targetLanguage=${targetLanguage || 'none'}`,
    );

    if (!image) {
      throw new HttpError(400, 'Please upload a menu image.');
    }
    if (!targetLanguage) {
      throw new HttpError(400, 'A targetLanguage is required.');
    }
    if (!isSupportedLanguage(targetLanguage)) {
      throw new HttpError(
        400,
        `Unsupported targetLanguage "${targetLanguage}". Supported languages: ${listLanguages()
          .map((language) => language.code)
          .join(', ')}.`,
      );
    }

    const language = normalizeLanguage(targetLanguage);
    const prompt = buildMenuTranslationPrompt(language);

    let generated;
    try {
      generated = await generatePoster([image], prompt);
    } catch (err) {
      throw new HttpError(502, 'The menu translation model failed to produce an image.');
    }

    const { buffer, contentType } = generated;
    const { key, url } = await saveImage(buffer, { contentType });

    log(
      `Menu translation completed: storageKey=${key}, targetLanguage=${language}, contentType=${contentType}, bytes=${buffer.length}`,
    );

    res.status(201).json({
      imageUrl: absoluteUrl(req, url),
      storageKey: key,
      targetLanguage: language,
    });
  } catch (err) {
    next(err);
  }
});

export default menuRouter;
