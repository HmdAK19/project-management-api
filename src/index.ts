import { createApp } from './app.js';
import { config } from './config/index.js';
import { prisma } from './config/prisma.js';
import { createGracefulShutdown } from './runtime/gracefulShutdown.js';

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`Project Management API listening on http://localhost:${config.port}`);
});

const shutdown = createGracefulShutdown({
  server,
  cleanup: () => prisma.$disconnect(),
});

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
