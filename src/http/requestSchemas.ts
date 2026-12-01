import { z } from 'zod';

export const id = z.string().trim().min(1).max(100);
export const optionalId = id.nullish();

export const positiveQueryInteger = z.string().regex(/^\d+$/).refine((value) => {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 && number <= 10_000_000;
}, 'Expected a positive integer').optional();
export const paginationQuery = z.object({ page: positiveQueryInteger, limit: positiveQueryInteger }).passthrough();
export const projectScopeQuery = z.object({ projectId: id.optional() }).passthrough();
