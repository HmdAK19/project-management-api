import assert from 'node:assert/strict';
import { fork, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { PrismaClient } from '@prisma/client';

if (existsSync('.env')) process.loadEnvFile();
if (process.env.NODE_ENV !== 'test' || !process.env.DATABASE_URL) {
  throw new Error('Use NODE_ENV=test and the URL of an isolated, migrated database');
}

const prisma = new PrismaClient();
const workers = [];
const email = `replicas-${randomUUID()}@example.test`;
const password = 'Portfolio-test-session-123!';
let projectId;

async function startWorker() {
  const worker = fork(new URL('./test-api-worker.mjs', import.meta.url), {
    env: { ...process.env, RATE_LIMIT_STORE: 'database' },
  });
  workers.push(worker);
  const port = await new Promise((resolve, reject) => {
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', (code) => reject(new Error(`API worker exited with ${code}`)));
  });
  return `http://127.0.0.1:${port}/api`;
}

async function request(base, path, { token, method = 'GET', body } = {}) {
  return fetch(base + path, {
    method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    ...(body && { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(10_000),
  });
}

try {
  const bases = await Promise.all([startWorker(), startWorker()]);
  for (const base of bases) assert.equal((await request(base, '/ready')).status, 200);

  for (const file of ['test-api.mjs', 'test-rbac.mjs']) {
    const [code] = await once(spawn(process.execPath, [file], {
      env: { ...process.env, API_URL: bases[0] },
      stdio: 'inherit',
    }), 'exit');
    assert.equal(code, 0, file);
  }

  const registration = await request(bases[0], '/auth/register', {
    method: 'POST', body: { name: 'Replica Test', email, password, confirmPassword: password },
  });
  assert.equal(registration.status, 201);
  const { accessToken: token } = await registration.json();
  const project = await request(bases[1], '/projects', {
    token, method: 'POST', body: { key: 'R' + randomUUID().slice(0, 8), name: 'Replica test' },
  });
  assert.equal(project.status, 201);
  ({ id: projectId } = (await project.json()).data);

  const writes = await Promise.all(Array.from({ length: 12 }, async (_, index) => {
    const response = await request(bases[index % 2], '/tasks', {
      token, method: 'POST', body: { projectId, title: `Concurrent task ${index}` },
    });
    assert.equal(response.status, 201, await response.clone().text());
    return (await response.json()).data.key;
  }));
  assert.equal(new Set(writes).size, writes.length);
  await Promise.all(bases.map(async (base, index) => {
    const response = await request(base, '/sprints', {
      token, method: 'POST', body: { projectId, name: `Active sprint ${index}`, status: 'ACTIVE' },
    });
    assert.equal(response.status, 201, await response.clone().text());
  }));
  assert.equal(await prisma.sprint.count({ where: { projectId, status: 'ACTIVE' } }), 1);

  const task = await prisma.task.findFirstOrThrow({ where: { projectId } });
  const board = await prisma.board.findFirstOrThrow({ where: { projectId }, include: { columns: true } });
  const column = board.columns[0];
  const changed = await request(bases[0], `/tasks/${task.id}/move`, {
    token, method: 'PATCH', body: { targetColumnId: column.id, targetOrder: 0 },
  });
  assert.equal(changed.status, 200);
  const columnResponse = await request(bases[1], `/projects/${projectId}/boards/${board.id}/columns/${column.id}`, {
    token, method: 'DELETE',
  });
  assert.equal(columnResponse.status, 400);
  for (const [route, body, field, value] of [
    ['subtasks', { title: 'Replica subtask' }, 'title', 'Replica subtask'],
    ['comments', { content: 'Replica comment' }, 'content', 'Replica comment'],
  ]) {
    const added = await request(bases[1], `/tasks/${task.id}/${route}`, { token, method: 'POST', body });
    assert.equal(added.status, 201);
    const record = (await added.json()).data;
    assert.equal(record[field], value);
    assert.equal((await request(bases[0], `/tasks/${task.id}/${route}/${record.id}`, { token, method: 'DELETE' })).status, 200);
  }

  const latencies = [];
  await Promise.all(Array.from({ length: 10 }, async (_, client) => {
    for (let index = 0; index < 12; index++) {
      const started = performance.now();
      const response = await request(bases[(client + index) % 2], `/tasks?projectId=${projectId}&page=1&limit=20`, { token });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).data.totalCount, writes.length);
      latencies.push(performance.now() - started);
    }
  }));
  latencies.sort((a, b) => a - b);
  console.log(`${latencies.length} reads across 2 API processes, p95 ${latencies[Math.ceil(latencies.length * 0.95) - 1].toFixed(1)} ms`);

  // Both HTTP listeners use loopback. Observe the combined counter up to its real limit.
  let limited = false;
  for (let index = 0; index < 30; index++) {
    const response = await request(bases[index % 2], '/auth/refresh?optional=true', { method: 'POST' });
    if (response.status === 429) {
      const other = await request(bases[(index + 1) % 2], '/auth/refresh?optional=true', { method: 'POST' });
      assert.equal(other.status, 429);
      limited = true;
      break;
    }
    assert.equal(response.status, 204);
  }
  assert.ok(limited, 'both replicas must share the auth quota');
  console.log('Cross-process write consistency and shared auth quota passed');

  const wiki = await request(bases[0], '/wiki', {
    token, method: 'POST', body: { projectId, title: 'Replica document' },
  });
  assert.equal(wiki.status, 201);
  assert.equal((await request(bases[1], `/projects/${projectId}`, { token, method: 'DELETE' })).status, 200);
  assert.equal(await prisma.wikiPage.count({ where: { projectId } }), 0);
} finally {
  try {
    if (projectId) {
      await prisma.wikiPage.deleteMany({ where: { projectId } });
      await prisma.project.deleteMany({ where: { id: projectId } });
    }
    await prisma.user.deleteMany({ where: { email } });
  } finally {
    await prisma.$disconnect();
    await Promise.all(workers.filter((worker) => worker.connected).map(async (worker) => {
      const done = once(worker, 'exit');
      worker.disconnect();
      await done;
    }));
  }
}
