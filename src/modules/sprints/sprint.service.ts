import { lockProject } from '../../config/lockProject.js';
import type { Prisma, SprintStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { NotFoundError, ValidationError } from '../../domain/errors/appError.js';

interface SprintChanges {
  name?: string;
  startDate?: string | null;
  endDate?: string | null;
  goal?: string | null;
  status?: SprintStatus;
}

async function findSprint(tx: Prisma.TransactionClient, projectId: string, id: string) {
  const sprint = await tx.sprint.findUnique({ where: { id, projectId } });
  if (!sprint) throw new NotFoundError('Sprint', id);
  return sprint;
}

async function deactivateOtherSprints(tx: Prisma.TransactionClient, projectId: string, id?: string) {
  await tx.sprint.updateMany({
    where: { projectId, status: 'ACTIVE', ...(id && { id: { not: id } }) },
    data: { status: 'FUTURE' },
  });
}

export async function create(projectId: string, userId: string, { name, status, startDate, endDate, goal }: SprintChanges & { name: string }) {
  return prisma.$transaction(async (tx) => {
    await lockProject(tx, projectId);
    if (status === 'ACTIVE') await deactivateOtherSprints(tx, projectId);
    const sprint = await tx.sprint.create({
      data: { projectId, name, status, startDate: startDate || null, endDate: endDate || null, goal: goal || null },
    });
    await tx.activityLog.create({ data: { projectId, userId, action: 'created a sprint', details: `Created sprint “${name}”.` } });
    return sprint;
  });
}

export async function update(projectId: string, id: string, userId: string, { name, startDate, endDate, goal, status }: SprintChanges) {
  return prisma.$transaction(async (tx) => {
    await lockProject(tx, projectId);
    if (status === 'ACTIVE') await deactivateOtherSprints(tx, projectId, id);
    await findSprint(tx, projectId, id);
    const sprint = await tx.sprint.update({ where: { id, projectId }, data: { name, startDate, endDate, goal, status } });
    const action = status === 'ACTIVE' ? 'started a sprint' : status ? 'changed sprint status' : 'updated a sprint';
    await tx.activityLog.create({ data: { projectId, userId, action, details: `Updated sprint “${sprint.name}”.` } });
    return sprint;
  });
}

export async function complete(projectId: string, id: string, userId: string, moveToSprintId?: string) {
  return prisma.$transaction(async (tx) => {
    await lockProject(tx, projectId);
    if (moveToSprintId) {
      const destination = await tx.sprint.findUnique({ where: { id: moveToSprintId, projectId }, select: { id: true } });
      if (!destination || destination.id === id) {
        throw new ValidationError('Destination sprint must be another sprint in the same project');
      }
    }
    await findSprint(tx, projectId, id);
    await tx.task.updateMany({
      where: { sprintId: id, projectId, status: { not: 'DONE' } },
      data: { sprintId: moveToSprintId ?? null },
    });
    const sprint = await tx.sprint.update({
      where: { id, projectId },
      data: { status: 'COMPLETED' },
      include: { tasks: { where: { projectId } } },
    });
    await tx.activityLog.create({ data: { projectId, userId, action: 'completed a sprint', details: `Completed sprint “${sprint.name}” and handled unfinished work.` } });
    return sprint;
  });
}

export async function remove(projectId: string, id: string, userId: string) {
  await prisma.$transaction(async (tx) => {
    await lockProject(tx, projectId);
    await findSprint(tx, projectId, id);
    const sprint = await tx.sprint.delete({ where: { id, projectId } });
    await tx.activityLog.create({ data: { projectId, userId, action: 'deleted a sprint', details: `Deleted sprint “${sprint.name}”.` } });
  });
}

export async function list(projectId: string) {
  return prisma.sprint.findMany({
    where: { OR: [{ projectId }, { projectId: null, tasks: { some: { projectId } } }] },
    include: {
      tasks: {
        where: { projectId },
        include: {
          assignee: true,
          reporter: true,
          subtasks: true,
          comments: true,
          project: true,
        },
      },
    },
    orderBy: { startDate: 'asc' },
  });
}

export async function get(projectId: string, id: string) {
  const sprint = await prisma.sprint.findUnique({
    where: { id, projectId },
    include: {
      tasks: {
        where: { projectId },
        include: {
          assignee: true,
          reporter: true,
          subtasks: { orderBy: { order: 'asc' } },
          comments: { include: { author: true }, orderBy: { createdAt: 'desc' } },
          project: true,
        },
      },
    },
  });
  if (!sprint) throw new NotFoundError('Sprint', id);
  return sprint;
}
