import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from './app.js';
import { createTaskBody } from './http/requestSchemas.js';
import { errorHandler } from './middleware/errorHandler.js';
import { validateRequest } from './middleware/validateRequest.js';

describe('application boundary', () => {
  it('exposes health status with hardened HTTP headers', async () => {
    const response = await request(createApp()).get('/api/health').expect(200);

    expect(response.body).toMatchObject({ success: true, data: { status: 'ok' } });
    expect(response.headers).toHaveProperty('content-security-policy');
    expect(response.headers).not.toHaveProperty('x-powered-by');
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

  it('does not disclose protected route existence to unauthenticated clients', async () => {
    const response = await request(createApp()).get('/api/not-a-route').expect(401);

    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'AUTHENTICATION_REQUIRED' },
    });
  });
});
