import { z } from 'zod';
import { id } from '../../http/requestSchemas.js';

export const completeSprintBody = z.object({ moveToSprintId: id.optional() }).strict();

const sprintFields = {
  name: z.string().trim().min(1).max(160),
  status: z.enum(['ACTIVE', 'FUTURE', 'COMPLETED']).optional(),
  startDate: z.string().max(50).nullish(),
  endDate: z.string().max(50).nullish(),
  goal: z.string().max(5_000).nullish(),
};

export const createSprintBody = z.object({ projectId: id, ...sprintFields }).strict();

export const updateSprintBody = z.object(sprintFields).partial().strict();

export const sprintStatusBody = z.object({ status: z.enum(['ACTIVE', 'FUTURE', 'COMPLETED']) }).strict();
