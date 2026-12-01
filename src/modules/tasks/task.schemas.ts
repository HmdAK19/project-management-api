import { z } from 'zod';
import { id, optionalId, paginationQuery, projectScopeQuery } from '../../http/requestSchemas.js';

export const taskStatus = z.enum(['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE']);
export const taskPriority = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
export const taskType = z.enum(['BUG', 'STORY', 'TASK', 'EPIC']);

const taskFields = {
  title: z.string().trim().min(1).max(240),
  description: z.string().max(20_000).optional(),
  status: taskStatus.optional(),
  priority: taskPriority.optional(),
  type: taskType.optional(),
  assigneeId: optionalId,
  sprintId: optionalId,
  boardId: optionalId,
  columnId: optionalId,
  loggedTime: z.number().nonnegative().max(1_000_000).optional(),
  estimatedTime: z.number().nonnegative().max(1_000_000).optional(),
  labels: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
  dueDate: z.string().max(50).nullish(),
};

export const createTaskBody = z.object({
  ...taskFields,
  projectId: id,
  subtasks: z.array(z.object({ title: z.string().trim().min(1).max(240), isDone: z.boolean().optional() })).max(100).optional(),
  comments: z.array(z.object({ content: z.string().trim().min(1).max(10_000), createdAt: z.string().optional() })).max(100).optional(),
}).strict();

export const updateTaskBody = z.object(taskFields).partial().strict();
export const moveTaskBody = z.object({
  targetColumnId: id,
  targetOrder: z.number().int().nonnegative(),
}).strict();

export const bulkSprintBody = z.object({
  projectId: id,
  taskIds: z.array(id).min(1).max(500),
  sprintId: optionalId,
}).strict();

export const subtaskBody = z.object({ title: z.string().trim().min(1).max(240) }).strict();

export const commentBody = z.object({ content: z.string().trim().min(1).max(10_000) }).strict();

export const taskListQuery = projectScopeQuery.extend({
  ...paginationQuery.shape,
  sprintId: id.optional(),
  boardId: id.optional(),
  assigneeId: id.optional(),
  status: taskStatus.optional(),
  type: taskType.optional(),
  search: z.string().trim().max(240).optional(),
});
