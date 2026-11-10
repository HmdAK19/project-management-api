import { randomUUID } from 'node:crypto';

import type { RequestHandler } from 'express';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

export const requestId: RequestHandler = (request, response, next) => {
  const suppliedRequestId = request.header('x-request-id');
  const id = suppliedRequestId && REQUEST_ID_PATTERN.test(suppliedRequestId)
    ? suppliedRequestId
    : randomUUID();

  response.locals.requestId = id;
  response.set('X-Request-Id', id);
  next();
};
