import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

function canonicalSchema(path) {
  return readFileSync(path, 'utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/provider = "(?:sqlite|postgresql)"/, 'provider = "database"')
    .replace(/^\s*\n/gm, '')
    .trim();
}

assert.equal(
  canonicalSchema('prisma/postgresql/schema.prisma'),
  canonicalSchema('prisma/schema.prisma'),
  'Prisma models must agree between SQLite and PostgreSQL',
);
