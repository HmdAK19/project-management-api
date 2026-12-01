import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from './app.js';
import { createTaskBody } from './modules/tasks/task.schemas.js';
import { errorHandler } from './middleware/errorHandler.js';
import { validateRequest } from './middleware/validateRequest.js';

describe('application boundary', () => {
  it('exposes health status with hardened HTTP headers', async () => {
    const response = await request(createApp()).get('/api/health').expect(200);

    expect(response.body).toMatchObject({ success: true, data: { status: 'ok' } });
    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(response.headers).toHaveProperty('content-security-policy');
    expect(response.headers).not.toHaveProperty('x-powered-by');
  });

  it('preserves a valid request ID and replaces an unsafe one', async () => {
    const valid = await request(createApp())
      .get('/api/health')
      .set('X-Request-Id', 'portfolio-check:123')
      .expect(200);
    const unsafe = await request(createApp())
      .get('/api/health')
      .set('X-Request-Id', 'unsafe request id')
      .expect(200);

    expect(valid.headers['x-request-id']).toBe('portfolio-check:123');
    expect(unsafe.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('reports database readiness without caching the result', async () => {
    const response = await request(createApp({ readinessCheck: async () => undefined }))
      .get('/api/ready')
      .expect(200);

    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toEqual({ success: true, data: { status: 'ready' } });
  });

  it('returns a sanitized unavailable response when the database is not ready', async () => {
    const response = await request(
      createApp({ readinessCheck: async () => Promise.reject(new Error('connection details')) })
    )
      .get('/api/ready')
      .expect(503);

    expect(response.body).toEqual({
      success: false,
      error: { code: 'SERVICE_UNAVAILABLE', message: 'Service is not ready' },
    });
    expect(JSON.stringify(response.body)).not.toContain('connection details');
  });

  it('rejects malformed task input before authentication or persistence', async () => {
    const validationApp = express();
    validationApp.use(express.json());
    validationApp.post('/tasks', validateRequest({ body: createTaskBody }), (_req, res) => res.sendStatus(204));
    validationApp.use(errorHandler);

    const response = await request(validationApp)
      .post('/tasks')
      .send({ projectId: '', title: '' })
      .expect(400);

    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_FAILED', message: 'Request validation failed' },
    });
  });

  it('rejects malformed JSON with the API error contract', async () => {
    const response = await request(createApp()).post('/api/auth/login')
      .type('json').send('{"email":').expect(400);
    expect(response.body.error).toMatchObject({ code: 'VALIDATION_FAILED', message: 'Malformed request body' });
  });

  it('returns a sanitized 415 for unsupported JSON encodings', async () => {
    const response = await request(createApp()).post('/api/auth/login')
      .set('Content-Type', 'application/json; charset=unsupported').send('{}').expect(415);
    expect(response.body.error).toEqual({
      code: 'VALIDATION_FAILED',
      message: 'Unsupported request body encoding',
    });
  });

  it('blocks untrusted browser origins from changing a session', async () => {
    const response = await request(createApp()).post('/api/auth/logout')
      .set('Origin', 'https://untrusted.example').expect(403);
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('does not disclose protected route existence to unauthenticated clients', async () => {
    const response = await request(createApp()).get('/api/not-a-route').expect(401);

    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'AUTHENTICATION_REQUIRED' },
    });
  });
});
