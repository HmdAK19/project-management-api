import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(moduleDirectory, '../../.env'), quiet: true });

const integer = (min: number, max: number) =>
  z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(min).max(max));

const env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: integer(1, 65_535).prefault('4000'),
  TRUST_PROXY_HOPS: integer(0, 10).prefault('0'),
  ACCESS_TOKEN_TTL_SECONDS: integer(1, 86_400).prefault('900'),
  REFRESH_TOKEN_TTL_DAYS: integer(1, 365).prefault('30'),
  RATE_LIMIT_STORE: z.enum(['memory', 'database']).optional(),
  DATABASE_URL: z.string().trim().min(1).optional(),
  JWT_SECRET: z.string().min(1).optional(),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
}).safeParse(process.env);

if (!env.success) {
  const fields = env.error.issues.map((issue) => issue.path.join('.')).join(', ');
  throw new Error(`Invalid environment variables: ${fields}`);
}

const settings = env.data;
const clientOrigins = settings.CLIENT_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean);
for (const origin of clientOrigins) {
  const url = URL.canParse(origin) ? new URL(origin) : undefined;
  if (!url || !['http:', 'https:'].includes(url.protocol) || origin !== url.origin) {
    throw new Error('CLIENT_ORIGIN must contain exact HTTP or HTTPS origins');
  }
}

if (settings.NODE_ENV === 'production') {
  if (!settings.DATABASE_URL) throw new Error('DATABASE_URL is required in production');
  if (process.env.VERCEL && !/^postgres(?:ql)?:\/\//.test(settings.DATABASE_URL)) {
    throw new Error('Vercel requires a persistent PostgreSQL DATABASE_URL');
  }
  if (process.env.VERCEL && (!process.env.CLIENT_ORIGIN || clientOrigins.length === 0)) {
    throw new Error('CLIENT_ORIGIN is required on Vercel');
  }
  if (!settings.JWT_SECRET || Buffer.byteLength(settings.JWT_SECRET) < 32 ||
      settings.JWT_SECRET === 'replace-with-a-long-random-secret') {
    throw new Error('JWT_SECRET must be a fresh random secret of at least 32 bytes in production');
  }
}

export const config = {
  port: settings.PORT,
  nodeEnv: settings.NODE_ENV,
  jwtSecret: settings.JWT_SECRET ?? 'local-development-only-secret',
  accessTokenTtlSeconds: settings.ACCESS_TOKEN_TTL_SECONDS,
  refreshTokenTtlDays: settings.REFRESH_TOKEN_TTL_DAYS,
  databaseUrl: settings.DATABASE_URL ?? 'file:./dev.db',
  clientOrigins,
  useDatabaseRateLimit: (settings.RATE_LIMIT_STORE ?? (settings.NODE_ENV === 'production' ? 'database' : 'memory')) === 'database',
  trustProxyHops: settings.TRUST_PROXY_HOPS,
} as const;
