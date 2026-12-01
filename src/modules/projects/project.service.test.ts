import type { DatabaseClient } from '../../config/prisma.js';
import { describe, expect, it, vi } from 'vitest';

import { ConflictError } from '../../domain/errors/appError.js';
import { ProjectService } from './project.service.js';

function withTransaction(transaction: Record<string, unknown>) {
  const database = {
    $transaction: vi.fn(async (operation: (client: typeof transaction) => Promise<unknown>) => operation(transaction)),
  } as unknown as DatabaseClient;
  return new ProjectService(database);
}

describe('ProjectService', () => {
  it('creates the project aggregate and audit record atomically', async () => {
    const created = { id: 'project-1', name: 'Platform', key: 'PLAT', boards: [], lead: {} };
    const transaction = {
      project: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue(created),
      },
      activityLog: { create: vi.fn().mockResolvedValue({ id: 'activity-1' }) },
    };
    const service = withTransaction(transaction);

    await expect(service.create('owner-1', { name: 'Platform', key: 'PLAT' })).resolves.toBe(created);
    expect(transaction.project.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        leadId: 'owner-1',
        members: { create: { userId: 'owner-1', role: 'OWNER' } },
      }),
    }));
    expect(transaction.activityLog.create).toHaveBeenCalledOnce();
  });

  it('rejects a duplicate project key before creating any aggregate records', async () => {
    const transaction = {
      project: {
        findUnique: vi.fn().mockResolvedValue({ id: 'existing' }),
        create: vi.fn(),
      },
      activityLog: { create: vi.fn() },
    };
    const service = withTransaction(transaction);

    await expect(service.create('owner-1', { name: 'Platform', key: 'PLAT' }))
      .rejects.toBeInstanceOf(ConflictError);
    expect(transaction.project.create).not.toHaveBeenCalled();
    expect(transaction.activityLog.create).not.toHaveBeenCalled();
  });
});
