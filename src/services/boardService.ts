import type { PrismaClient } from '@prisma/client';

import { prisma } from '../config/prisma.js';
import { NotFoundError, ValidationError } from '../middleware/errorHandler.js';

export interface BoardColumnInput {
  id?: string;
  name: string;
  status: string;
  order?: number;
}

export interface UpdateBoardInput {
  name?: string;
  description?: string | null;
  columns?: BoardColumnInput[];
}

export class BoardService {
  constructor(private readonly database: PrismaClient) {}

  async update(boardId: string, input: UpdateBoardInput) {
    return this.database.$transaction(async (transaction) => {
      const board = await transaction.board.findUnique({ where: { id: boardId }, select: { id: true } });
      if (!board) throw new NotFoundError('Board', boardId);

      if (input.columns) {
        const suppliedIds = input.columns.flatMap((column) => column.id ? [column.id] : []);
        if (new Set(suppliedIds).size !== suppliedIds.length) {
          throw new ValidationError('Column ids must be unique');
        }

        const existingColumns = await transaction.boardColumn.findMany({
          where: { boardId },
          select: { id: true, _count: { select: { tasks: true } } },
        });
        const existingIds = new Set(existingColumns.map((column) => column.id));
        if (suppliedIds.some((id) => !existingIds.has(id))) {
          throw new ValidationError('Every existing column id must belong to this board');
        }

        const removedColumns = existingColumns.filter((column) => !suppliedIds.includes(column.id));
        if (removedColumns.some((column) => column._count.tasks > 0)) {
          throw new ValidationError('Move tasks out of a column before removing it');
        }
        if (removedColumns.length) {
          await transaction.boardColumn.deleteMany({
            where: { id: { in: removedColumns.map((column) => column.id) }, boardId },
          });
        }
        await Promise.all(input.columns.map((column, index) =>
          column.id
            ? transaction.boardColumn.update({
                where: { id: column.id },
                data: { name: column.name, status: column.status, order: column.order ?? index },
              })
            : transaction.boardColumn.create({
                data: { boardId, name: column.name, status: column.status, order: column.order ?? index },
              }),
        ));
      }

      return transaction.board.update({
        where: { id: boardId },
        data: { name: input.name, description: input.description },
        include: { columns: { orderBy: { order: 'asc' } } },
      });
    });
  }

  async delete(boardId: string): Promise<void> {
    await this.database.$transaction(async (transaction) => {
      const board = await transaction.board.findUnique({ where: { id: boardId } });
      if (!board) throw new NotFoundError('Board', boardId);

      const sibling = await transaction.board.findFirst({
        where: { projectId: board.projectId, id: { not: board.id } },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
      await transaction.task.updateMany({
        where: { boardId: board.id },
        data: { boardId: sibling?.id ?? null, columnId: null },
      });
      await transaction.board.delete({ where: { id: board.id } });
    });
  }
}

export const boardService = new BoardService(prisma);
