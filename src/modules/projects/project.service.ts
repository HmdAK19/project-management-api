import type { DatabaseClient } from '../../config/prisma.js';

import { prisma } from '../../config/prisma.js';
import { createDefaultBoardColumns } from '../boards/default-board-columns.js';
import { lockProject } from '../../config/lockProject.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../domain/errors/appError.js';

export interface ProjectInput {
  name: string;
  key: string;
  category?: string;
  description?: string;
  rgb?: string;
}

export type ProjectUpdate = Partial<ProjectInput>;

export class ProjectService {
  constructor(private readonly database: DatabaseClient) {}

  async list(actorId: string, skip: number, limit: number) {
    const where = { members: { some: { userId: actorId } } };
    const { projects, totalCount, taskCounts } = await this.database.$transaction(async (tx) => {
      const projects = await tx.project.findMany({
        where,
        include: {
          lead: true,
          members: {
            include: { user: { select: { id: true, name: true, email: true, avatar: true, color: true } } },
            orderBy: { createdAt: 'asc' },
          },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip,
        take: limit,
      });
      const totalCount = await tx.project.count({ where });
      const projectIds = projects.map(({ id }) => id);
      const taskCounts = await tx.task.groupBy({
        by: ['projectId'],
        where: { projectId: { in: projectIds } },
        _count: true,
      });
      const openCounts = await tx.task.groupBy({
        by: ['projectId'],
        where: { projectId: { in: projectIds }, status: { not: 'DONE' } },
        _count: { _all: true, assigneeId: true },
      });
      const openByProject = new Map(openCounts.map((count) => [count.projectId, count._count]));
      const totals = new Map(taskCounts.map((count) => [count.projectId, count._count]));
      return { projects, totalCount, taskCounts: { totals, openByProject } };
    });
    const data = projects.map((project) => {
      const open = taskCounts.openByProject.get(project.id);
      return {
        ...project,
        stats: {
          totalTasks: taskCounts.totals.get(project.id) ?? 0,
          openTasks: open?._all ?? 0,
          unassignedTasks: open ? open._all - open.assigneeId : 0,
        },
      };
    });
    return { data, totalCount };
  }

  async get(projectId: string) {
    const project = await this.database.project.findUnique({
      where: { id: projectId },
      include: { lead: true, boards: { include: { columns: { orderBy: { order: 'asc' } } } } },
    });
    if (!project) throw new NotFoundError('Project', projectId);
    return project;
  }

  async create(actorId: string, input: ProjectInput) {
    return this.database.$transaction(async (transaction) => {
      const duplicate = await transaction.project.findUnique({ where: { key: input.key }, select: { id: true } });
      if (duplicate) throw new ConflictError(`Project key '${input.key}' already exists`);

      const project = await transaction.project.create({
        data: {
          name: input.name,
          key: input.key,
          leadId: actorId,
          category: input.category ?? '',
          description: input.description ?? '',
          rgb: input.rgb ?? '#0052CC',
          members: { create: { userId: actorId, role: 'OWNER' } },
          boards: {
            create: {
              name: `${input.name} Board`,
              description: `Default board for ${input.name}`,
              columns: { create: createDefaultBoardColumns() },
            },
          },
        },
        include: { lead: true, boards: { include: { columns: { orderBy: { order: 'asc' } } } } },
      });
      await transaction.activityLog.create({
        data: {
          projectId: project.id,
          userId: actorId,
          action: 'created the project',
          details: `Created project “${project.name}” (${project.key}).`,
        },
      });
      return project;
    });
  }

  async update(projectId: string, actorId: string, input: ProjectUpdate) {
    return this.database.$transaction(async (transaction) => {
      const existing = await transaction.project.findUnique({ where: { id: projectId }, select: { id: true } });
      if (!existing) throw new NotFoundError('Project', projectId);
      if (input.key) {
        const duplicate = await transaction.project.findFirst({
          where: { key: input.key, id: { not: projectId } },
          select: { id: true },
        });
        if (duplicate) throw new ConflictError(`Project key '${input.key}' already exists`);
      }

      const project = await transaction.project.update({
        where: { id: projectId },
        data: input,
        include: { lead: true },
      });
      await transaction.activityLog.create({
        data: {
          projectId,
          userId: actorId,
          action: 'updated project settings',
          details: `Updated project “${project.name}”.`,
        },
      });
      return project;
    });
  }

  async delete(projectId: string, actorId: string): Promise<void> {
    await this.database.$transaction(async (transaction) => {
      await lockProject(transaction, projectId);
      const actor = await transaction.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId: actorId } },
        select: { role: true },
      });
      if (actor?.role !== 'OWNER') throw new ForbiddenError('Only the project owner can delete this project');
      await transaction.wikiPage.deleteMany({ where: { projectId } });
      await transaction.project.delete({ where: { id: projectId } });
    });
  }
}

export const projectService = new ProjectService(prisma);
