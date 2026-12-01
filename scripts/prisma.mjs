import { spawnSync } from 'node:child_process';
import { closeSync, existsSync, openSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

if (existsSync('.env')) process.loadEnvFile();

const [command, ...args] = process.argv.slice(2);
const databaseUrl = process.env.DATABASE_URL ?? 'file:./dev.db';
const provider = databaseUrl.split(':')[0];
const schema = provider === 'file'
  ? 'prisma/schema.prisma'
  : ['postgres', 'postgresql'].includes(provider)
    ? 'prisma/postgresql/schema.prisma'
    : undefined;

if (!schema || !command) throw new Error('Expected a Prisma command and a SQLite or PostgreSQL DATABASE_URL');
const terms = command === 'deploy' ? ['migrate', 'deploy'] : command === 'migrate' ? ['migrate', 'dev'] : [command];
// On Windows the schema engine can fail to create a missing SQLite file.
if (process.platform === 'win32' && provider === 'file' && command === 'deploy') {
  const databasePath = decodeURIComponent(databaseUrl.slice(5).split('?')[0]);
  if (databasePath && databasePath !== ':memory:') {
    try {
      closeSync(openSync(resolve(dirname(schema), databasePath), 'wx'));
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
}
const migrationUrl = provider !== 'file' && command === 'deploy'
  ? process.env.DIRECT_URL?.trim() || databaseUrl
  : databaseUrl;

const result = spawnSync(process.execPath, [
  resolve('node_modules/prisma/build/index.js'), ...terms, '--schema', schema, ...args,
], { stdio: 'inherit', env: { ...process.env, DATABASE_URL: migrationUrl } });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
