import { lockProject } from '../../config/lockProject.js';
import type { Prisma, Task, TaskStatus, TaskType } from '@prisma/client';
import type { z } from 'zod';
import { prisma, type DatabaseClient } from '../../config/prisma.js';
import { NotFoundError } from '../../domain/errors/appError.js';
import type { createTaskBody, updateTaskBody, bulkSprintBody, moveTaskBody } from './task.schemas.js';
import { parseJsonField, stringifyJsonField, nowISO } from '../../utils/helpers.js';
import { recordActivity } from '../activity/record-activity.js';
import { TaskIntegrityService } from './task-integrity.service.js';
import { taskKeyService } from './task-key.service.js';

export const fullInclude = {
  assignee: true,
  reporter: true,
  subtasks: { orderBy: { order: 'asc' } },
  comments: { include: { author: true }, orderBy: { createdAt: 'desc' } },
  project: true,
  sprint: true,
  board: true,
  column: true,
} satisfies Prisma.TaskInclude;

export function transformTask<T extends Pick<Task, 'labels'>>(task: T) {
  return {
    ...task,
    labels: parseJsonField<string[]>(task.labels, []),
  };
}

async function nextColumnOrder(tx: Pick<DatabaseClient, 'task'>, projectId: string, columnId: string) {
  const { _max } = await tx.task.aggregate({ where: { projectId, columnId }, _max: { order: true } });
  return (_max.order ?? -1) + 1;
}

export async function createTask(projectId: string, actorId: string, input: z.infer<typeof createTaskBody>) {
  return prisma.$transaction(async (tx) => {
    await lockProject(tx, projectId);
    const integrity = new TaskIntegrityService(tx);
    const {
      title, description, status, priority, type,
      assigneeId, sprintId, boardId, columnId,
      loggedTime, estimatedTime, subtasks, comments, labels, dueDate,
    } = input;

    const key = await taskKeyService.allocate(projectId, tx);
    await integrity.ensureAssignee(projectId, assigneeId);
    const { column } = await integrity.validateRelations(projectId, { sprintId, boardId, columnId });
    const order = column ? await nextColumnOrder(tx, projectId, column.id) : 0;

    const task = await tx.task.create({
      data: {
        key,
        title,
        description: description || '',
        status: (column?.status || status || 'TODO') as TaskStatus,
        priority: priority || 'MEDIUM',
        type: type || 'TASK',
        assigneeId: assigneeId || null,
        reporterId: actorId,
        projectId,
        sprintId: sprintId || null,
        boardId: column?.boardId || boardId || null,
        columnId: column?.id || null,
        order,
        loggedTime: loggedTime || 0,
        estimatedTime: estimatedTime || 0,
        labels: stringifyJsonField(labels),
        dueDate: dueDate || null,
        createdAt: nowISO(),
        subtasks: subtasks
          ? { create: subtasks.map((s: { title: string; isDone?: boolean }, i: number) => ({
              title: s.title,
              isDone: s.isDone || false,
              order: i,
            })) }
          : undefined,
        comments: comments
          ? { create: comments.map((c: { content: string; createdAt?: string }) => ({
              authorId: actorId,
              content: c.content,
              createdAt: c.createdAt || nowISO(),
            })) }
          : undefined,
      },
      include: fullInclude,
    });
    await recordActivity({ projectId, userId: actorId, action: 'created a task', details: `Created “${task.title}” with ${task.priority.toLowerCase()} priority.`, taskId: task.id, taskKey: task.key }, tx);

    return transformTask(task);
  });
}

export async function updateTask(projectId: string, actorId: string, taskId: string, input: z.infer<typeof updateTaskBody>) {
  return prisma.$transaction(async (tx) => {
    await lockProject(tx, projectId);
    const integrity = new TaskIntegrityService(tx);
    const existing = await tx.task.findUnique({ where: { id: taskId, projectId } });
    if (!existing) throw new NotFoundError('Task', taskId);

    const {
      title, description, status, priority, type,
      assigneeId, sprintId, boardId, columnId,
      loggedTime, estimatedTime, labels, dueDate,
    } = input;

    const data: Prisma.TaskUncheckedUpdateInput = {};
    if (assigneeId !== undefined) await integrity.ensureAssignee(existing.projectId, assigneeId);
    const { column } = await integrity.validateRelations(existing.projectId, { sprintId, boardId, columnId });
    if (title !== undefined) data.title = title;
    if (description !== undefined) data.description = description;
    if (status !== undefined) data.status = status;
    if (priority !== undefined) data.priority = priority;
    if (type !== undefined) data.type = type;
    if (assigneeId !== undefined) data.assigneeId = assigneeId || null;
    if (sprintId !== undefined) data.sprintId = sprintId || null;
    if (boardId !== undefined) {
      data.boardId = boardId || null;
      if (columnId === undefined) data.columnId = null;
    }
    if (columnId !== undefined) {
      data.columnId = columnId || null;
      if (column) {
        if (column.id !== existing.columnId) data.order = await nextColumnOrder(tx, projectId, column.id);
        data.boardId = column.boardId;
        data.status = column.status as TaskStatus;
      }
    }
    if (loggedTime !== undefined) data.loggedTime = loggedTime;
    if (estimatedTime !== undefined) data.estimatedTime = estimatedTime;
    if (labels !== undefined) data.labels = stringifyJsonField(labels);
    if (dueDate !== undefined) data.dueDate = dueDate || null;

    const task = await tx.task.update({
      where: { id: taskId, projectId },
      data,
      include: fullInclude,
    });
    const changed = Object.keys(data);
    await recordActivity({ projectId: existing.projectId, userId: actorId, action: 'updated a task', details: changed.length ? `Changed ${changed.join(', ')} on “${task.title}”.` : `Updated “${task.title}”.`, taskId: task.id, taskKey: task.key }, tx);

    return transformTask(task);
  });
}

export async function deleteTask(projectId: string, actorId: string, taskId: string) {
  return prisma.$transaction(async (tx) => {
    await lockProject(tx, projectId);
    const existing = await tx.task.findUnique({ where: { id: taskId, projectId } });
    if (!existing) throw new NotFoundError('Task', taskId);

    await recordActivity({ projectId: existing.projectId, userId: actorId, action: 'deleted a task', details: `Deleted “${existing.title}”.`, taskId: existing.id, taskKey: existing.key }, tx);
    await tx.task.delete({ where: { id: taskId, projectId } });
  });
}

export async function bulkAssignSprint(projectId: string, actorId: string, input: z.infer<typeof bulkSprintBody>) {
  return prisma.$transaction(async (tx) => {
    await lockProject(tx, projectId);
    const { taskIds, sprintId } = input;

    if (sprintId) {
      const sprint = await tx.sprint.findFirst({ where: { id: sprintId, projectId } });
      if (!sprint) throw new NotFoundError('Sprint', sprintId);
    }

    const result = await tx.task.updateMany({
      where: { id: { in: taskIds }, projectId },
      data: { sprintId: sprintId || null },
    });
    await recordActivity({ projectId, userId: actorId, action: sprintId ? 'planned tasks into a sprint' : 'moved tasks to backlog', details: `${result.count} task${result.count === 1 ? '' : 's'} ${sprintId ? 'were assigned to a sprint' : 'were returned to the backlog'}.` }, tx);
    return result.count;
  });
}

export async function moveTask(projectId: string, actorId: string, taskId: string, input: z.infer<typeof moveTaskBody>) {
  return prisma.$transaction(async (tx) => {
    await lockProject(tx, projectId);
    const { targetColumnId, targetOrder } = input;

    const existing = await tx.task.findUnique({ where: { id: taskId, projectId } });
    if (!existing) throw new NotFoundError('Task', taskId);

    const destinationColumn = await tx.boardColumn.findFirst({
      where: { id: targetColumnId, board: { projectId: existing.projectId } },
    });
    if (!destinationColumn) throw new NotFoundError('Column', targetColumnId);

    const sourceTasks = existing.columnId
      ? await tx.task.findMany({
          where: { projectId, columnId: existing.columnId },
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
        })
      : [];
    const destinationTasks = existing.columnId === targetColumnId
      ? sourceTasks
      : await tx.task.findMany({
          where: { projectId, columnId: targetColumnId },
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
        });
    const sourceWithoutTask = sourceTasks.filter((task) => task.id !== taskId);
    const reorderedDestination = existing.columnId === targetColumnId
      ? sourceWithoutTask
      : destinationTasks.filter((task) => task.id !== taskId);
    const destinationIndex = Math.max(
      0,
      Math.min(targetOrder, reorderedDestination.length),
    );
    reorderedDestination.splice(destinationIndex, 0, existing);

    const sourceUpdates = existing.columnId === targetColumnId
      ? []
      : sourceWithoutTask.flatMap((task, order) =>
          task.order === order ? [] : [tx.task.update({ where: { id: task.id }, data: { order } })],
        );
    const destinationUpdates = reorderedDestination.flatMap((task, order) => {
      if (task.id !== taskId && task.order === order) return [];
      return [tx.task.update({
        where: { id: task.id },
        data: task.id === taskId
          ? {
              columnId: destinationColumn.id,
              boardId: destinationColumn.boardId,
              status: destinationColumn.status as TaskStatus,
              order,
            }
          : { order },
      })];
    });
    await Promise.all([...sourceUpdates, ...destinationUpdates]);

    const task = await tx.task.findUniqueOrThrow({
      where: { id: taskId, projectId },
      include: fullInclude,
    });
    await recordActivity({ projectId: existing.projectId, userId: actorId, action: existing.status === task.status ? 'reordered a task' : 'changed task status', details: existing.status === task.status ? `Reordered “${task.title}” on the board.` : `Moved “${task.title}” from ${existing.status.toLowerCase()} to ${task.status.toLowerCase()}.`, taskId: task.id, taskKey: task.key }, tx);
    return transformTask(task);
  });
}

interface TaskFilters {
  sprintId?: string;
  status?: TaskStatus;
  boardId?: string;
  assigneeId?: string;
  type?: TaskType;
  search?: string;
}

export async function listTasks(projectId: string, { sprintId, status, boardId, assigneeId, type, search }: TaskFilters, pagination?: { skip: number; limit: number }) {
  const where: Prisma.TaskWhereInput = { projectId };
  if (sprintId === 'backlog') where.sprintId = null;
  else if (sprintId) where.sprintId = sprintId;
  if (status) where.status = status;
  if (boardId) where.boardId = boardId;
  if (assigneeId) where.assigneeId = assigneeId;
  if (type) where.type = type;
  if (search) {
    where.OR = [
      { title: { contains: search } },
      { key: { contains: search } },
      { description: { contains: search } },
    ];
  }

  const [tasks, totalCount] = await prisma.$transaction([
    prisma.task.findMany({
      where,
      include: fullInclude,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      skip: pagination?.skip,
      take: pagination?.limit,
    }),
    ...(pagination ? [prisma.task.count({ where })] : []),
  ]);
  return { data: tasks.map(transformTask), totalCount: totalCount ?? 0 };

}

export async function getTask(projectId: string, taskId: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId, projectId },
    include: fullInclude,
  });
  if (!task) throw new NotFoundError('Task', taskId);
  return transformTask(task);
}
