import { NotFoundError, ConflictError } from '../../domain/errors/appError.js';
import { prisma } from '../../config/prisma.js';

export async function addSubtask(taskId: string, projectId: string, title: string) {
  return prisma.$transaction(async (tx) => {
    // Serialize append operations for the same parent before reading its current order.
    const parent = await tx.task.updateMany({ where: { id: taskId, projectId }, data: { updatedAt: new Date() } });
    if (!parent.count) throw new NotFoundError('Task', taskId);
    const { _max } = await tx.subtask.aggregate({ where: { taskId }, _max: { order: true } });
    return tx.subtask.create({ data: { taskId, title, order: (_max.order ?? -1) + 1 } });
  });
}

export async function toggleSubtask(taskId: string, subtaskId: string) {
  const subtask = await prisma.subtask.findUnique({ where: { id: subtaskId, taskId } });
  if (!subtask) throw new NotFoundError('Subtask', subtaskId);
  const updated = await prisma.subtask.updateManyAndReturn({
    where: { id: subtaskId, taskId, isDone: subtask.isDone },
    data: { isDone: !subtask.isDone },
  });
  if (!updated.length) throw new ConflictError('Subtask changed concurrently');
  return updated[0];
}

export async function deleteSubtask(taskId: string, subtaskId: string) {
  const deleted = await prisma.subtask.deleteMany({ where: { id: subtaskId, taskId } });
  if (!deleted.count) throw new NotFoundError('Subtask', subtaskId);
}

export async function addComment(taskId: string, actorId: string, content: string) {
  return prisma.comment.create({
    data: { taskId, authorId: actorId, content },
    include: { author: true },
  });
}

export async function deleteComment(taskId: string, commentId: string) {
  const deleted = await prisma.comment.deleteMany({ where: { id: commentId, taskId } });
  if (!deleted.count) throw new NotFoundError('Comment', commentId);
}
