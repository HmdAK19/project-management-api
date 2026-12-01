import { PrismaClient } from '@prisma/client';
import { config } from './index.js';

function createPrismaClient() {
  return new PrismaClient({
    datasourceUrl: config.databaseUrl,
    omit: { user: { password: true } },
  });
}

export type DatabaseClient = ReturnType<typeof createPrismaClient>;

const globalForPrisma = globalThis as typeof globalThis & {
  prisma?: DatabaseClient;
};

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (config.nodeEnv !== 'production') {
  globalForPrisma.prisma = prisma;
}
