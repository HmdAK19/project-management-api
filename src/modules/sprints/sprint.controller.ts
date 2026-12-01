import type { Request, Response } from 'express';
import { getActorId, getProjectScope } from '../../http/projectScope.js';
import * as sprints from './sprint.service.js';

/**
 * GET /api/sprints
 */
export async function getAllSprints(req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await sprints.list(getProjectScope(req)) });
}

/**
 * GET /api/sprints/:id
 */
export async function getSprintById(req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await sprints.get(getProjectScope(req), req.params.id) });
}

export async function createSprint(req: Request, res: Response): Promise<void> {
  const sprint = await sprints.create(getProjectScope(req), getActorId(req), req.body);
  res.status(201).json({ success: true, data: sprint });
}

export async function updateSprint(req: Request, res: Response): Promise<void> {
  const sprint = await sprints.update(getProjectScope(req), req.params.id, getActorId(req), req.body);
  res.json({ success: true, data: sprint });
}

export async function updateSprintStatus(req: Request, res: Response): Promise<void> {
  const sprint = await sprints.update(getProjectScope(req), req.params.id, getActorId(req), { status: req.body.status });
  res.json({ success: true, data: sprint });
}

export async function completeSprint(req: Request, res: Response): Promise<void> {
  const sprint = await sprints.complete(getProjectScope(req), req.params.id, getActorId(req), req.body.moveToSprintId);
  res.json({ success: true, data: sprint });
}

export async function deleteSprint(req: Request, res: Response): Promise<void> {
  await sprints.remove(getProjectScope(req), req.params.id, getActorId(req));
  res.json({ success: true, message: 'Sprint deleted' });
}
