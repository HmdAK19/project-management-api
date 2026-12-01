import type { DatabaseClient } from '../../config/prisma.js';

import { prisma } from '../../config/prisma.js';
import { NotFoundError } from '../../domain/errors/appError.js';

export class TaskKeyService {
  constructor(private readonly database: DatabaseClient) {}

  async allocate(projectId: string, transaction?: Pick<DatabaseClient, "project">): Promise<string> {
    if (!transaction) return this.database.$transaction((tx) => this.allocate(projectId, tx));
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
  }
}

export const taskKeyService = new TaskKeyService(prisma);
