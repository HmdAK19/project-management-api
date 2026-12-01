import { createApp } from './app.js';
import { config } from './config/index.js';
import { prisma } from './config/prisma.js';
import { createGracefulShutdown } from './runtime/gracefulShutdown.js';

const app = createApp();

if (!process.env.VERCEL) {
  const server = app.listen(config.port, () => {
    console.log(`Project Management API listening on http://localhost:${config.port}`);
  });

  server.requestTimeout = 30_000;
  server.headersTimeout = 10_000;

  const rateLimitCleanup = config.useDatabaseRateLimit
    ? setInterval(() => {
        void prisma.rateLimitCounter.deleteMany({ where: { expiresAt: { lte: BigInt(Date.now()) } } })
          .catch(() => console.warn('Could not prune expired rate limit counters'));
      }, 60_000)
    : undefined;
  rateLimitCleanup?.unref();

  const shutdown = createGracefulShutdown({
    server,
    cleanup: () => {
      clearInterval(rateLimitCleanup);
      return prisma.$disconnect();
    },
  });

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

export default app;
