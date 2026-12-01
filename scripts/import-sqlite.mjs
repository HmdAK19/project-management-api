import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { Prisma, PrismaClient } from '@prisma/client';

if (existsSync('.env')) process.loadEnvFile();

const [sourcePath] = process.argv.slice(2);
const targetUrl = process.env.DATABASE_URL;
if (!sourcePath || !targetUrl || !/^postgres(?:ql)?:\/\//.test(targetUrl)) {
  throw new Error('Pass a migrated SQLite database path and set DATABASE_URL to the empty PostgreSQL destination');
}

// Parent rows must exist before their relations. Sessions and rate-limit counters
// are intentionally recreated on PostgreSQL as clients reconnect.
const modelOrder = [
  'User', 'Project', 'ProjectMember', 'Board', 'BoardColumn', 'Sprint',
  'Task', 'Subtask', 'Comment', 'ActivityLog', 'WikiPage',
];
const models = modelOrder.map((name) => Prisma.dmmf.datamodel.models.find((model) => model.name === name));
const source = new DatabaseSync(sourcePath, { readOnly: true });
const destination = new PrismaClient();

function quote(identifier) {
  return '"' + identifier.replaceAll('"', '""') + '"';
}

function convert(field, value) {
  if (value === null) return null;
  if (field.type === 'Boolean') return Boolean(value);
  if (field.type === 'DateTime') {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(value)) {
      value = value.replace(' ', 'T') + 'Z';
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new Error(`Invalid SQLite timestamp in ${field.name}`);
    return date;
  }
  return value;
}

try {
  source.exec('BEGIN');
  const stats = await destination.$transaction(async (tx) => {
    const counts = [];
    for (const model of models) {
      const delegate = tx[model.name[0].toLowerCase() + model.name.slice(1)];
      if (await delegate.count()) throw new Error(`Destination table ${model.name} must be empty`);
      const fields = model.fields.filter((field) => field.kind !== 'object');
      const columns = fields.map((field) => quote(field.dbName ?? field.name)).join(', ');
      const select = source.prepare(`SELECT ${columns} FROM ${quote(model.dbName ?? model.name)}
        WHERE "id" > ? ORDER BY "id" LIMIT 500`);
      let cursor = '';
      let count = 0;
      for (;;) {
        const rows = select.all(cursor);
        if (!rows.length) break;
        const data = rows.map((row) => Object.fromEntries(fields.map((field) =>
          [field.name, convert(field, row[field.dbName ?? field.name])],
        )));
        const inserted = await delegate.createMany({ data });
        count += inserted.count;
        cursor = rows.at(-1).id;
      }
      counts.push([model.name, count]);
    }
    return counts;
  }, { timeout: 300_000 });
  for (const [model, count] of stats) console.log(`${model}: ${count} imported`);
} finally {
  source.close();
  await destination.$disconnect();
}
