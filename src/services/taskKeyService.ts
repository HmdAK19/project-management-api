import type { PrismaClient } from '@prisma/client';

import { prisma } from '../config/prisma.js';
import { NotFoundError } from '../middleware/errorHandler.js';

export class TaskKeyService {
  constructor(private readonly database: PrismaClient) {}

  async allocate(projectId: string): Promise<string> {
    return this.database.$transaction(async (transaction) => {
      const project = await transaction.project.findUnique({
        where: { id: projectId },
        select: { id: true },
      });
      if (!project) throw new NotFoundError('Project', projectId);

      const updated = await transaction.project.update({
        where: { id: projectId },
        data: { nextTaskNumber: { increment: 1 } },
        select: { key: true, nextTaskNumber: true },
      });
      return `${updated.key}-${updated.nextTaskNumber - 1}`;
    });
  }
}

export const taskKeyService = new TaskKeyService(prisma);
