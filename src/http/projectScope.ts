import type { Request } from 'express';
import { ForbiddenError } from '../domain/errors/appError.js';

export function getProjectScope(req: Request): string {
  if (!req.authorizedProjectId) throw new ForbiddenError();
  return req.authorizedProjectId;
}

export function getActorId(req: Request): string {
  if (!req.auth) throw new ForbiddenError();
  return req.auth.id;
}
