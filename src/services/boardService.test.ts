import type { PrismaClient } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';

import { ValidationError } from '../middleware/errorHandler.js';
import { BoardService } from './boardService.js';

function serviceWith(transaction: Record<string, unknown>) {
  const database = {
    $transaction: vi.fn(async (operation: (client: typeof transaction) => Promise<unknown>) => operation(transaction)),
  } as unknown as PrismaClient;
  return new BoardService(database);
}

describe('BoardService', () => {
  it('refuses to remove a column that still owns tasks', async () => {
    const transaction = {
      board: {
        findUnique: vi.fn().mockResolvedValue({ id: 'board-1' }),
        update: vi.fn(),
      },
      boardColumn: {
        findMany: vi.fn().mockResolvedValue([{ id: 'column-1', _count: { tasks: 2 } }]),
        deleteMany: vi.fn(),
        update: vi.fn(),
        create: vi.fn(),
      },
    };
    const service = serviceWith(transaction);

    await expect(service.update('board-1', { columns: [] })).rejects.toBeInstanceOf(ValidationError);
    expect(transaction.boardColumn.deleteMany).not.toHaveBeenCalled();
    expect(transaction.board.update).not.toHaveBeenCalled();
  });

  it('detaches tasks before deleting their board', async () => {
    const transaction = {
      board: {
        findUnique: vi.fn().mockResolvedValue({ id: 'board-1', projectId: 'project-1' }),
        findFirst: vi.fn().mockResolvedValue({ id: 'board-2' }),
        delete: vi.fn().mockResolvedValue({ id: 'board-1' }),
      },
      task: { updateMany: vi.fn().mockResolvedValue({ count: 3 }) },
    };
    const service = serviceWith(transaction);

    await service.delete('board-1');

    expect(transaction.task.updateMany).toHaveBeenCalledWith({
      where: { boardId: 'board-1' },
      data: { boardId: 'board-2', columnId: null },
    });
    expect(transaction.board.delete).toHaveBeenCalledWith({ where: { id: 'board-1' } });
  });
});
