import { z } from 'zod';
import { id, optionalId, positiveQueryInteger, projectScopeQuery } from '../../http/requestSchemas.js';

export const createActivityBody = z.object({
  projectId: id,
  action: z.string().trim().min(1).max(200),
  details: z.string().max(5_000).optional(),
  taskId: optionalId,
  taskKey: z.string().max(100).nullish(),
}).strict();

export const activityListQuery = projectScopeQuery.extend({
  limit: positiveQueryInteger,
  taskId: id.optional(),
  userId: id.optional(),
  action: z.string().max(200).optional(),
  before: z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid date').optional(),
});
