import type { DatabaseClient } from '../../config/prisma.js';

import { lockProject } from '../../config/lockProject.js';
import { prisma } from '../../config/prisma.js';
import { createDefaultBoardColumns } from './default-board-columns.js';
import { NotFoundError, ValidationError } from '../../domain/errors/appError.js';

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

interface CreateBoardInput {
  name?: string;
  title?: string;
  description?: string;
  columns?: Omit<BoardColumnInput, 'id'>[];
}

export class BoardService {
  constructor(private readonly database: DatabaseClient) {}

  async list(projectId: string) {
    const where = { projectId };
    const boards = await this.database.board.findMany({
      where,
      include: { columns: { orderBy: { order: 'asc' } }, project: true },
      orderBy: { createdAt: 'asc' },
    });
    return boards.map((board) => ({ ...board, title: board.name, type: 'kanban', columns: board.columns.map((column) => ({ ...column, title: column.name, tasks: [] })) }));
  }

  async get(projectId: string, id: string) {
    const board = await this.database.board.findUnique({
      where: { id, projectId },
      include: {
        columns: { orderBy: { order: 'asc' } },
        project: true,
        tasks: {
          where: { projectId },
          include: {
            assignee: true,
            sprint: true,
            reporter: true,
            subtasks: { orderBy: { order: 'asc' } },
            comments: { include: { author: true }, orderBy: { createdAt: 'desc' } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!board) throw new NotFoundError('Board', id);
    return board;
  }

  async create(projectId: string, { name, title, columns, description }: CreateBoardInput) {
    const boardName = name || title;
    if (!boardName) throw new ValidationError('Board title is required');
    return this.database.$transaction(async (tx) => {
      await lockProject(tx, projectId);
      return tx.board.create({
        data: {
          projectId,
          name: boardName,
          description: description ?? '',
          columns: { create: columns ?? createDefaultBoardColumns() },
        },
        include: { columns: { orderBy: { order: 'asc' } } },
      });
    });
  }

  async toggleFavorite(projectId: string, id: string) {
    return this.database.$transaction(async (tx) => {
      await lockProject(tx, projectId);
      const existing = await tx.board.findUnique({ where: { id, projectId }, select: { isFavorite: true } });
      if (!existing) throw new NotFoundError('Board', id);
      return tx.board.update({
        where: { id, projectId }, data: { isFavorite: !existing.isFavorite }, select: { id: true, isFavorite: true },
      });
    });
  }

  async update(projectId: string, boardId: string, input: UpdateBoardInput) {
    return this.database.$transaction(async (transaction) => {
      await lockProject(transaction, projectId);
      const board = await transaction.board.findUnique({ where: { id: boardId, projectId }, select: { id: true } });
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

  async delete(projectId: string, boardId: string): Promise<void> {
    await this.database.$transaction(async (transaction) => {
      await lockProject(transaction, projectId);
      const board = await transaction.board.findUnique({ where: { id: boardId, projectId } });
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
      // Older rows can reference a column without carrying its board id.
      await transaction.task.updateMany({
        where: { column: { boardId: board.id } },
        data: { columnId: null },
      });
      await transaction.board.delete({ where: { id: board.id } });
    });
  }
}

export const boardService = new BoardService(prisma);
