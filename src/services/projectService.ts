import type { PrismaClient } from '@prisma/client';

import { prisma } from '../config/prisma.js';
import { createDefaultBoardColumns } from '../domain/defaultBoardColumns.js';
import { ConflictError, NotFoundError } from '../middleware/errorHandler.js';

export interface ProjectInput {
  name: string;
  key: string;
  category?: string;
  description?: string;
  rgb?: string;
}

export type ProjectUpdate = Partial<ProjectInput>;

export class ProjectService {
  constructor(private readonly database: PrismaClient) {}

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

  async delete(projectId: string): Promise<void> {
    await this.database.$transaction(async (transaction) => {
      const existing = await transaction.project.findUnique({ where: { id: projectId }, select: { id: true } });
      if (!existing) throw new NotFoundError('Project', projectId);
      await transaction.project.delete({ where: { id: projectId } });
    });
  }
}

export const projectService = new ProjectService(prisma);
