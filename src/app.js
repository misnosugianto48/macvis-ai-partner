import express from 'express';
import { createApiRouter } from './routes/api.routes.js';
import { logger } from './utils/logger.js';

export function createApp({
  chatService,
  progressRepository,
  ttsService,
  translateService,
  publicDir,
  defaultApiKey,
}) {
  const app = express();

  app.use(express.json({ limit: '5mb' }));
  app.use(express.static(publicDir));

  app.use(
    '/api',
    createApiRouter({
      chatService,
      progressRepository,
      ttsService,
      translateService,
      defaultApiKey,
    }),
  );

  app.use((err, req, res, _next) => {
    const status = err.status || 500;
    logger.error('HTTP request error', {
      method: req.method,
      path: req.originalUrl,
      status,
      message: err.message,
    });
    res.status(status).json({ error: err.message || 'Internal Server Error' });
  });

  return app;
}
