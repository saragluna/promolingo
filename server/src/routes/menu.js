import { Router } from 'express';
import multer from 'multer';
import { config } from '../config.js';
import { generatePoster } from '../services/foundryClient.js';
import { HostedImageAgentError } from '../services/hostedImageAgent.js';
import { saveImage } from '../services/storage.js';
import {
  buildMenuTranslationPrompt,
  isSupportedLanguage,
  listLanguages,
  normalizeLanguage,
} from '../services/menu.js';
import { log } from '../services/logger.js';
import {
  HttpError,
  ALLOWED_MIME_TYPES,
  fieldToString,
  fieldToStringArray,
  absoluteUrl,
} from './poster.js';

const MAX_MENU_INSTRUCTION_LENGTH = 4000;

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
    // Accept multiple languages via `targetLanguages` (repeated or
    // comma-separated). `targetLanguage` remains supported as an alias for
    // single-language requests.
    const requestedLanguages = [
      ...fieldToStringArray(body.targetLanguages),
      ...fieldToStringArray(body.targetLanguage),
    ];
    const customPrompt = fieldToString(body.prompt);
    const refinement = fieldToString(body.refinement);

    log(
      `Menu translation request received: imageType=${image?.mimetype || 'none'}, targetLanguages=${requestedLanguages.join(',') || 'none'}, hasPrompt=${Boolean(customPrompt)}, hasRefinement=${Boolean(refinement)}`,
    );

    if (!image) {
      throw new HttpError(400, 'Please upload a menu image.');
    }
    if (requestedLanguages.length === 0) {
      throw new HttpError(400, 'At least one targetLanguage is required.');
    }
    if (customPrompt.length > MAX_MENU_INSTRUCTION_LENGTH) {
      throw new HttpError(400, `prompt must be at most ${MAX_MENU_INSTRUCTION_LENGTH} characters.`);
    }
    if (refinement.length > MAX_MENU_INSTRUCTION_LENGTH) {
      throw new HttpError(400, `refinement must be at most ${MAX_MENU_INSTRUCTION_LENGTH} characters.`);
    }

    // De-duplicate while preserving the requested order.
    const languages = [];
    for (const requested of requestedLanguages) {
      const normalized = normalizeLanguage(requested);
      if (!isSupportedLanguage(normalized)) {
        throw new HttpError(
          400,
          `Unsupported targetLanguage "${requested}". Supported languages: ${listLanguages()
            .map((language) => language.code)
            .join(', ')}.`,
        );
      }
      if (!languages.includes(normalized)) {
        languages.push(normalized);
      }
    }

    const maxLanguages = config.menu.maxTargetLanguages;
    if (languages.length > maxLanguages) {
      throw new HttpError(
        400,
        `Too many target languages: ${languages.length} requested but at most ${maxLanguages} are allowed per request.`,
      );
    }

    const results = [];
    for (const language of languages) {
      const prompt = buildMenuTranslationPrompt(language, {
        prompt: customPrompt,
        refinement,
      });

      let generated;
      try {
        generated = await generatePoster([image], prompt, {
          sessionKey: req.get('X-PromoLingo-Client-Id'),
        });
      } catch (err) {
        if (err instanceof HostedImageAgentError) {
          throw err;
        }
        throw new HttpError(502, 'The menu translation model failed to produce an image.');
      }

      const { buffer, contentType } = generated;
      const { key, url } = await saveImage(buffer, { contentType });

      log(
        `Menu translation completed: storageKey=${key}, targetLanguage=${language}, contentType=${contentType}, bytes=${buffer.length}`,
      );

      results.push({
        imageUrl: absoluteUrl(req, url),
        storageKey: key,
        targetLanguage: language,
      });
    }

    res.status(201).json({ results });
  } catch (err) {
    next(err);
  }
});

export default menuRouter;
