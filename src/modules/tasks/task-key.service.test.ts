import type { DatabaseClient } from '../../config/prisma.js';
import { describe, expect, it, vi } from 'vitest';

import { NotFoundError } from '../../domain/errors/appError.js';
import { TaskKeyService } from './task-key.service.js';

function createService(project: { id: string } | null, updated = { key: 'APP', nextTaskNumber: 43 }) {
  const transaction = {
    project: {
      findUnique: vi.fn().mockResolvedValue(project),
      update: vi.fn().mockResolvedValue(updated),
    },
  };
  const database = {
    $transaction: vi.fn(async (operation: (client: typeof transaction) => Promise<string>) => operation(transaction)),
  } as unknown as DatabaseClient;
  return { service: new TaskKeyService(database), transaction };
}

describe('TaskKeyService', () => {
  it('allocates a key with one atomic project counter increment', async () => {
    const { service, transaction } = createService({ id: 'project-1' });

    await expect(service.allocate('project-1')).resolves.toBe('APP-42');
    expect(transaction.project.update).toHaveBeenCalledWith({
      where: { id: 'project-1' },
      data: { nextTaskNumber: { increment: 1 } },
      select: { key: true, nextTaskNumber: true },
    });
  });

  it('fails without incrementing when the project does not exist', async () => {
    const { service, transaction } = createService(null);

    await expect(service.allocate('missing')).rejects.toBeInstanceOf(NotFoundError);
    expect(transaction.project.update).not.toHaveBeenCalled();
  });
});
