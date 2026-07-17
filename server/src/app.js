import express from 'express';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { posterRouter, HttpError } from './routes/poster.js';
import { menuRouter } from './routes/menu.js';
import { speechRouter } from './routes/speech.js';
import { captionRouter } from './routes/caption.js';
import { getLocalStorageDir } from './services/storage.js';
import { log, logError } from './services/logger.js';

const speechDebugDir = fileURLToPath(new URL('../public/speech-debug', import.meta.url));
const reviewAssetsDir = fileURLToPath(new URL('../public/review', import.meta.url));
const voiceInputModuleDir = fileURLToPath(
  new URL('../../packages/voice-input/src', import.meta.url),
);
const debugStaticOptions = {
  setHeaders(res) {
    res.setHeader('Cache-Control', 'no-store');
  },
};

export function createApp() {
  const app = express();

  // Allow the local Next.js frontend (and any configured origins) to call the
  // API from the browser. CORS_ALLOWED_ORIGINS is a comma-separated allowlist;
  // when unset, any origin is echoed back for permissive local development.
  const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (allowedOrigins.length === 0 || allowedOrigins.includes(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-PromoLingo-Client-Id');
      res.setHeader('Access-Control-Max-Age', '86400');
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.use(express.json());
  app.use((req, res, next) => {
    const startedAt = process.hrtime.bigint();

    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      log(`${req.method} ${req.originalUrl} ${res.statusCode} ${durationMs.toFixed(1)}ms`);
    });

    next();
  });

  // Health check.
  app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  // Poster generation API.
  app.use('/api/poster', posterRouter);
  app.use('/api/speech', speechRouter);

  // Menu translation API.
  app.use('/api/menu', menuRouter);

  // Social-media caption generation API.
  app.use('/api/caption', captionRouter);

  // Standalone browser harness for testing Speech before the product frontend
  // is available. Only the reusable voice-input source modules are exposed.
  app.use('/speech-debug/voice-input', express.static(voiceInputModuleDir, debugStaticOptions));
  app.use('/speech-debug', express.static(speechDebugDir, debugStaticOptions));

  // Serve locally-stored posters so they can be downloaded.
  if (config.storage.driver === 'local') {
    app.use('/images', express.static(getLocalStorageDir()));
  }

  // Static assets for the review feature (e.g. the rejected-poster placeholder).
  app.use('/review-assets', express.static(reviewAssetsDir));

  // 404 handler.
  app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Centralised error handler.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err instanceof HttpError ? err.status : err.status || 500;
    if (status >= 500) {
      logError(`${req.method} ${req.originalUrl} failed with ${status}:`, err);
    }
    res.status(status).json({ error: err.message || 'Internal server error' });
  });

  return app;
}

export default createApp;
