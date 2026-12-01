import { z } from 'zod';
import { id } from '../../http/requestSchemas.js';
import { taskStatus } from '../tasks/task.schemas.js';

const boardColumn = z.object({
  id: id.optional(),
  name: z.string().trim().min(1).max(120),
  status: taskStatus,
  order: z.number().int().nonnegative().optional(),
}).strict();

export const updateBoardBody = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  description: z.string().max(5_000).nullish(),
  columns: z.array(boardColumn).max(50).optional(),
}).strict();

export const createBoardBody = z.object({
  projectId: id.optional(),
  name: z.string().trim().min(1).max(160).optional(),
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().max(5_000).optional(),
  columns: z.array(boardColumn.omit({ id: true })).max(50).optional(),
}).strict().refine((input) => Boolean(input.name || input.title), {
  message: 'Board name is required',
  path: ['name'],
});
