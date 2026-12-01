import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const base = process.env.API_URL ?? 'http://localhost:4000/api';
const prisma = new PrismaClient();
const email = `session-${randomUUID()}@example.test`;
const password = 'Portfolio123!';

function auth(path, { body, cookie } = {}) {
  return fetch(`${base}/auth/${path}`, {
    method: 'POST',
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(cookie && { Cookie: cookie }),
    },
    ...(body && { body: JSON.stringify(body) }),
  });
}

function refreshCookie(response) {
  const header = response.headers.get('set-cookie');
  assert.match(header ?? '', /^refreshToken=[^;]+;/);
  assert.match(header, /HttpOnly/i);
  return header.split(';')[0];
}

try {
  const register = await auth('register', { body: { email, name: 'Session Test', password, confirmPassword: password } });
  assert.equal(register.status, 201);
  const original = refreshCookie(register);
  const registration = await register.json();
  assert.equal(registration.user.email, email);
  assert.ok(registration.accessToken);
  assert.ok(!Object.hasOwn(registration.user, 'password'));

  const login = await auth('login', { body: { email, password } });
  assert.equal(login.status, 200);
  assert.ok(!Object.hasOwn((await login.json()).user, 'password'));

  const rotations = await Promise.all([
    auth('refresh', { cookie: original }),
    auth('refresh', { cookie: original }),
  ]);
  assert.deepEqual(rotations.map((response) => response.status).sort(), [200, 401]);
  const winner = rotations.find((response) => response.ok);
  const replacement = refreshCookie(winner);
  assert.notEqual(replacement, original);
  assert.ok((await winner.json()).accessToken);

  const logout = await auth('logout', { cookie: replacement });
  assert.equal(logout.status, 200);
  assert.equal((await auth('refresh?optional=true')).status, 204);

  const activeSessions = await prisma.refreshToken.count({
    where: { user: { email }, revokedAt: null },
  });
  assert.ok(activeSessions <= 1);
  console.log('Session lifecycle and single-winner refresh checks passed');
} finally {
  try {
    await prisma.user.deleteMany({ where: { email } });
  } finally {
    await prisma.$disconnect();
  }
}
