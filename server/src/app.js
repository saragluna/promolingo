import express from 'express';
import { config } from './config.js';
import { posterRouter, HttpError } from './routes/poster.js';
import { menuRouter } from './routes/menu.js';
import { speechRouter } from './routes/speech.js';
import { getLocalStorageDir } from './services/storage.js';
import { log, logError } from './services/logger.js';

export function createApp() {
  const app = express();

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

  // Serve locally-stored posters so they can be downloaded.
  if (config.storage.driver === 'local') {
    app.use('/images', express.static(getLocalStorageDir()));
  }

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
