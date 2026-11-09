import { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { NotFoundError } from '../middleware/errorHandler.js';
import { getPagination, paginated } from '../utils/pagination.js';
import { projectService } from '../services/projectService.js';

/**
 * GET /api/projects
 */
export async function getAllProjects(req: Request, res: Response): Promise<void> {
  const { limit, page, skip } = getPagination(req.query);
  const where = { members: { some: { userId: req.auth?.id } } };
  const [projects, totalCount] = await prisma.$transaction([
    prisma.project.findMany({
      where,
      include: {
        lead: true,
        members: { include: { user: { select: { id: true, name: true, email: true, avatar: true, color: true } } }, orderBy: { createdAt: 'asc' } },
        tasks: { select: { status: true, assigneeId: true } },
      },
      orderBy: { createdAt: 'asc' },
      skip,
      take: limit,
    }),
    prisma.project.count({ where }),
  ]);
  const data = projects.map(({ tasks, ...project }) => ({
    ...project,
    stats: {
      totalTasks: tasks.length,
      openTasks: tasks.filter((task) => task.status !== 'DONE').length,
      unassignedTasks: tasks.filter((task) => task.status !== 'DONE' && !task.assigneeId).length,
    },
  }));
  res.json({ success: true, data: paginated(data, page, limit, totalCount) });
}

/**
 * GET /api/projects/:id
 */
export async function getProjectById(req: Request, res: Response): Promise<void> {
  const project = await prisma.project.findUnique({
    where: { id: req.params.id },
    include: { lead: true, boards: { include: { columns: { orderBy: { order: 'asc' } } } } },
  });
  if (!project) throw new NotFoundError('Project', req.params.id);
  res.json({ success: true, data: project });
}

/**
 * POST /api/projects
 * Also creates a default board with the standard workflow columns.
 */
export async function createProject(req: Request, res: Response): Promise<void> {
  const project = await projectService.create(req.auth!.id, req.body);
  res.status(201).json({ success: true, data: project });
}

/**
 * PUT /api/projects/:id
 */
export async function updateProject(req: Request, res: Response): Promise<void> {
  const project = await projectService.update(req.params.id, req.auth!.id, req.body);
  res.json({ success: true, data: project });
}

/**
 * DELETE /api/projects/:id
 * Cascades to delete boards, columns, and tasks.
 */
export async function deleteProject(req: Request, res: Response): Promise<void> {
  await projectService.delete(req.params.id);
  res.json({ success: true, message: 'Project and all related data deleted' });
}
