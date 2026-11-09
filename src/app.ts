import path from 'node:path';
import { fileURLToPath } from 'node:url';

import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';

import { config } from './config/index.js';
import { errorHandler } from './middleware/errorHandler.js';
import router from './routes/index.js';

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: config.clientOrigins, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use('/api', rateLimit({
    windowMs: 15 * 60 * 1_000,
    limit: 500,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
  }));
  app.use('/api/auth', rateLimit({
    windowMs: 15 * 60 * 1_000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
  }));

  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      data: { status: 'ok', timestamp: new Date().toISOString(), version: '1.0.0' },
    });
  });
  app.use(router);
  app.use('/api', (_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'RESOURCE_NOT_FOUND', message: 'API route not found' },
    });
  });

  if (config.nodeEnv === 'production') {
    const frontendDist = path.resolve(moduleDirectory, '../../dist');
    app.use(express.static(frontendDist));
    app.get('*', (_req, res) => res.sendFile(path.join(frontendDist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}

export default createApp;
