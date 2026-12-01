import { getActorId, getProjectScope } from '../../http/projectScope.js';
import { taskListQuery } from './task.schemas.js';
import type { Request, Response } from 'express';
import * as details from './task-details.service.js';
import { getPagination, paginated } from '../../utils/pagination.js';
import * as tasks from './task.service.js';

/**
 * GET /api/tasks?projectId=xxx&sprintId=xxx&status=xxx&boardId=xxx&assigneeId=xxx&type=xxx
 */
export async function getTasks(req: Request, res: Response): Promise<void> {
  const query = taskListQuery.parse(req.query);
  const pagination = query.page !== undefined || query.limit !== undefined ? getPagination(req.query) : undefined;
  const { data, totalCount } = await tasks.listTasks(getProjectScope(req), query, pagination);
  res.json({ success: true, data: pagination ? paginated(data, pagination.page, pagination.limit, totalCount) : data });
}

/**
 * GET /api/tasks/:id
 */
export async function getTaskById(req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await tasks.getTask(getProjectScope(req), req.params.id) });
}

/**
 * POST /api/tasks
 */
export async function createTask(req: Request, res: Response): Promise<void> {
  const task = await tasks.createTask(getProjectScope(req), getActorId(req), req.body);
  res.status(201).json({ success: true, data: task });
}

/**
 * PUT /api/tasks/:id
 */
export async function updateTask(req: Request, res: Response): Promise<void> {
  const task = await tasks.updateTask(getProjectScope(req), getActorId(req), req.params.id, req.body);
  res.json({ success: true, data: task });
}

/**
 * DELETE /api/tasks/:id
 */
export async function deleteTask(req: Request, res: Response): Promise<void> {
  await tasks.deleteTask(getProjectScope(req), getActorId(req), req.params.id);
  res.json({ success: true, message: 'Task deleted' });
}

/** POST /api/tasks/bulk-sprint - Assign multiple project tasks to a sprint or backlog. */
export async function bulkAssignSprint(req: Request, res: Response): Promise<void> {
  const updatedCount = await tasks.bulkAssignSprint(getProjectScope(req), getActorId(req), req.body);
  res.json({ success: true, data: { updatedCount } });
}

/**
 * PATCH /api/tasks/:id/move – Move task to new status (and optionally sprint)
 */
export async function moveTask(req: Request, res: Response): Promise<void> {
  const task = await tasks.moveTask(getProjectScope(req), getActorId(req), req.params.id, req.body);
  res.json({ success: true, data: task });
}

// ─────────── Subtask endpoints ────────────

/**
 * POST /api/tasks/:taskId/subtasks
 */
export async function addSubtask(req: Request, res: Response): Promise<void> {
  const subtask = await details.addSubtask(req.params.taskId, getProjectScope(req), req.body.title);
  res.status(201).json({ success: true, data: subtask });
}

export async function toggleSubtask(req: Request, res: Response): Promise<void> {
  const subtask = await details.toggleSubtask(req.params.taskId, req.params.subtaskId);
  res.json({ success: true, data: subtask });
}

export async function deleteSubtask(req: Request, res: Response): Promise<void> {
  await details.deleteSubtask(req.params.taskId, req.params.subtaskId);
  res.json({ success: true, message: 'Subtask deleted' });
}

export async function addComment(req: Request, res: Response): Promise<void> {
  const comment = await details.addComment(req.params.taskId, getActorId(req), req.body.content);
  res.status(201).json({ success: true, data: comment });
}

export async function deleteComment(req: Request, res: Response): Promise<void> {
  await details.deleteComment(req.params.taskId, req.params.commentId);
  res.json({ success: true, message: 'Comment deleted' });
}
