import { prisma } from '../../config/prisma.js';
import { NotFoundError } from '../../domain/errors/appError.js';

const include = { user: { select: { id: true, name: true, avatar: true, color: true } } } as const;

export function list(projectId: string, { taskId, userId, action, before, limit }: {
  taskId?: string;
  userId?: string;
  action?: string;
  before?: string;
  limit?: string;
}) {
  return prisma.activityLog.findMany({
    where: {
      projectId,
      taskId,
      userId,
      action: action ? { contains: action } : undefined,
      timestamp: before ? { lt: new Date(before) } : undefined,
    },
    include,
    orderBy: [{ timestamp: 'desc' }, { id: 'desc' }],
    take: Math.min(100, Number(limit ?? 50)),
  });
}

export async function create(projectId: string, userId: string, { action, details, taskId, taskKey }: {
  action: string;
  details?: string;
  taskId?: string | null;
  taskKey?: string | null;
}) {
  if (taskId) {
    const task = await prisma.task.findUnique({ where: { id: taskId, projectId }, select: { id: true } });
    if (!task) throw new NotFoundError('Task', taskId);
  }
  return prisma.activityLog.create({
    data: { projectId, userId, action, details: details ?? '', taskId, taskKey },
    include,
  });
}

export async function remove(projectId: string, id: string) {
  const removed = await prisma.activityLog.deleteMany({ where: { id, projectId } });
  if (!removed.count) throw new NotFoundError('ActivityLog', id);
}
