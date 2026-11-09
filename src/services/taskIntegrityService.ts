import type { PrismaClient } from '@prisma/client';

import { prisma } from '../config/prisma.js';
import { ValidationError } from '../middleware/errorHandler.js';

export interface TaskRelationInput {
  sprintId?: string | null;
  boardId?: string | null;
  columnId?: string | null;
}

export class TaskIntegrityService {
  constructor(private readonly database: PrismaClient) {}

  async ensureAssignee(projectId: string, assigneeId: string | null | undefined): Promise<void> {
    if (!assigneeId) return;
    const member = await this.database.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: assigneeId } },
      select: { id: true },
    });
    if (!member) throw new ValidationError('Assignee must be a member of this project');
  }

  async validateRelations(projectId: string, input: TaskRelationInput) {
    const [sprint, board, column] = await Promise.all([
      input.sprintId
        ? this.database.sprint.findFirst({ where: { id: input.sprintId, projectId }, select: { id: true } })
        : null,
      input.boardId
        ? this.database.board.findFirst({ where: { id: input.boardId, projectId }, select: { id: true } })
        : null,
      input.columnId
        ? this.database.boardColumn.findFirst({
            where: { id: input.columnId, board: { projectId } },
            select: { id: true, boardId: true, status: true },
          })
        : null,
    ]);

    if (input.sprintId && !sprint) throw new ValidationError('Sprint must belong to the task project');
    if (input.boardId && !board) throw new ValidationError('Board must belong to the task project');
    if (input.columnId && !column) throw new ValidationError('Column must belong to the task project');
    if (input.boardId && column && column.boardId !== input.boardId) {
      throw new ValidationError('Column must belong to the selected board');
    }
    return { column };
  }
}

export const taskIntegrityService = new TaskIntegrityService(prisma);
