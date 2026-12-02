import path from 'node:path';
import { fileURLToPath } from 'node:url';

import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet, { type HelmetOptions } from 'helmet';

import { config } from './config/index.js';
import { prisma } from './config/prisma.js';
import { DatabaseRateLimitStore } from './middleware/databaseRateLimitStore.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestId } from './middleware/requestId.js';
import router from './routes/index.js';

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
// Vercel's type checker sees the CommonJS namespace for Helmet's default export.
const securityHeaders = helmet as unknown as (options?: HelmetOptions) => express.RequestHandler;

interface CreateAppOptions {
  sharedRateLimit?: boolean;
  readinessCheck?: () => Promise<void>;
}

const throttledResponse = { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests' } };

const checkDatabaseReadiness = async () => {
  await prisma.$queryRaw`SELECT 1`;
};

export function createApp({ readinessCheck = checkDatabaseReadiness, sharedRateLimit = config.useDatabaseRateLimit }: CreateAppOptions = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxyHops || false);
  app.use(requestId);
  app.use(securityHeaders());
  app.use(cors({ origin: config.clientOrigins, credentials: true }));
  app.use('/api', rateLimit({
    windowMs: 15 * 60 * 1_000,
    limit: 500,
    ...(sharedRateLimit && { store: new DatabaseRateLimitStore('api') }),
    skip: (req) => req.path === '/health' || req.path === '/ready',
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: throttledResponse,
  }));
  app.use('/api/auth', rateLimit({
    windowMs: 15 * 60 * 1_000,
    limit: 30,
    ...(sharedRateLimit && { store: new DatabaseRateLimitStore('auth') }),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: throttledResponse,
  }));

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({
      success: true,
      data: { status: 'ok', timestamp: new Date().toISOString(), version: '1.0.0' },
    });
  });
  app.get('/api/ready', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await readinessCheck();
      res.json({ success: true, data: { status: 'ready' } });
    } catch {
      res.status(503).json({
        success: false,
        error: { code: 'SERVICE_UNAVAILABLE', message: 'Service is not ready' },
      });
    }
  });
  app.use('/api/auth', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const origin = req.get('Origin');
    if (origin && !config.clientOrigins.includes(origin)) {
      res.status(403).json({ success: false, error: { code: 'ACCESS_DENIED', message: 'Origin is not allowed' } });
      return;
    }
    next();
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

export default createApp();
