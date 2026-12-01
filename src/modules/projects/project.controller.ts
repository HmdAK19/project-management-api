import { Request, Response } from 'express';
import { getActorId } from '../../http/projectScope.js';
import { getPagination, paginated } from '../../utils/pagination.js';
import { projectService } from './project.service.js';

/**
 * GET /api/projects
 */
export async function getAllProjects(req: Request, res: Response): Promise<void> {
  const { limit, page, skip } = getPagination(req.query);
  const { data, totalCount } = await projectService.list(getActorId(req), skip, limit);
  res.json({ success: true, data: paginated(data, page, limit, totalCount) });
}

/**
 * GET /api/projects/:id
 */
export async function getProjectById(req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await projectService.get(req.params.id) });
}

/**
 * POST /api/projects
 * Also creates a default board with the standard workflow columns.
 */
export async function createProject(req: Request, res: Response): Promise<void> {
  const project = await projectService.create(getActorId(req), req.body);
  res.status(201).json({ success: true, data: project });
}

/**
 * PUT /api/projects/:id
 */
export async function updateProject(req: Request, res: Response): Promise<void> {
  const project = await projectService.update(req.params.id, getActorId(req), req.body);
  res.json({ success: true, data: project });
}

/**
 * DELETE /api/projects/:id
 * Cascades to delete boards, columns, and tasks.
 */
export async function deleteProject(req: Request, res: Response): Promise<void> {
  await projectService.delete(req.params.id, getActorId(req));
  res.json({ success: true, message: 'Project and all related data deleted' });
}
