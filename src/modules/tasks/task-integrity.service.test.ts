import type { DatabaseClient } from '../../config/prisma.js';
import { describe, expect, it, vi } from 'vitest';

import { ValidationError } from '../../domain/errors/appError.js';
import { TaskIntegrityService } from './task-integrity.service.js';

function createDatabase() {
  return {
    projectMember: { findUnique: vi.fn() },
    sprint: { findFirst: vi.fn() },
    board: { findFirst: vi.fn() },
    boardColumn: { findFirst: vi.fn() },
  };
}

describe('TaskIntegrityService', () => {
  it('rejects assignees outside the project', async () => {
    const database = createDatabase();
    database.projectMember.findUnique.mockResolvedValue(null);
    const service = new TaskIntegrityService(database as unknown as DatabaseClient);

    await expect(service.ensureAssignee('project-1', 'user-2')).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects a column from another project', async () => {
    const database = createDatabase();
    database.boardColumn.findFirst.mockResolvedValue(null);
    const service = new TaskIntegrityService(database as unknown as DatabaseClient);

    await expect(service.validateRelations('project-1', { columnId: 'foreign-column' }))
      .rejects.toBeInstanceOf(ValidationError);
    expect(database.boardColumn.findFirst).toHaveBeenCalledWith({
      where: { id: 'foreign-column', board: { projectId: 'project-1' } },
      select: { id: true, boardId: true, status: true },
    });
  });

  it('returns the canonical board and status for a valid column', async () => {
    const database = createDatabase();
    database.boardColumn.findFirst.mockResolvedValue({
      id: 'column-1',
      boardId: 'board-1',
      status: 'IN_PROGRESS',
    });
    const service = new TaskIntegrityService(database as unknown as DatabaseClient);

    await expect(service.validateRelations('project-1', { columnId: 'column-1' })).resolves.toEqual({
      column: { id: 'column-1', boardId: 'board-1', status: 'IN_PROGRESS' },
    });
  });
});
