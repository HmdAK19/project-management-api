import { lockProject } from '../../config/lockProject.js';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { assignableRolesFor, isProjectRole } from '../../domain/authorization.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../domain/errors/appError.js';
import type { ProjectRole } from '../../types/authorization.js';
import { recordActivity } from '../activity/record-activity.js';

const memberInclude = {
  user: { select: { id: true, name: true, email: true, avatar: true, color: true } },
} as const;

interface MembershipScope {
  projectId: string;
  actorId: string;
}

async function getActor(tx: Prisma.TransactionClient, { projectId, actorId }: MembershipScope) {
  const actor = await tx.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: actorId } },
  });
  if (!actor) throw new ForbiddenError('You are not a member of this project');
  return actor;
}

async function getMember(tx: Prisma.TransactionClient, projectId: string, memberId: string) {
  const member = await tx.projectMember.findUnique({ where: { id: memberId, projectId } });
  if (!member) throw new NotFoundError('Project member', memberId);
  return member;
}

function assertAssignable(actorRole: ProjectRole, role: ProjectRole, message: string) {
  if (!assignableRolesFor(actorRole).includes(role)) throw new ForbiddenError(message);
}

export async function add(scope: MembershipScope, userId: string, role: ProjectRole = 'MEMBER') {
  if (!userId || !isProjectRole(role) || role === 'OWNER') {
    throw new ValidationError('A valid user and assignable role are required');
  }
  const { projectId, actorId } = scope;
  return prisma.$transaction(async (tx) => {
    await lockProject(tx, scope.projectId);
    const actor = await getActor(tx, scope);
    assertAssignable(actor.role, role, 'You cannot assign this role');
    const existing = await tx.projectMember.findUnique({ where: { projectId_userId: { projectId, userId } } });
    if (existing) throw new ConflictError('User is already a project member');
    const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw new NotFoundError('User', userId);
    const member = await tx.projectMember.create({ data: { projectId, userId, role }, include: memberInclude });
    await recordActivity({
      projectId, userId: actorId, action: 'added a team member',
      details: `Added ${member.user.name} as ${role.toLowerCase()}.`,
    }, tx);
    return member;
  });
}

export async function update(scope: MembershipScope, memberId: string, role: ProjectRole) {
  if (!isProjectRole(role)) throw new ValidationError('A valid project role is required');
  const { projectId, actorId } = scope;
  return prisma.$transaction(async (tx) => {
    await lockProject(tx, scope.projectId);
    const actor = await getActor(tx, scope);
    const member = await getMember(tx, projectId, memberId);
    if (member.role === 'OWNER' || role === 'OWNER') {
      throw new ForbiddenError('Ownership must be transferred through the dedicated endpoint');
    }
    assertAssignable(actor.role, member.role, 'You cannot assign this role');
    assertAssignable(actor.role, role, 'You cannot assign this role');
    const updated = await tx.projectMember.update({
      where: { id: member.id, role: member.role }, data: { role }, include: memberInclude,
    });
    await recordActivity({
      projectId, userId: actorId, action: 'changed a member role',
      details: `Changed ${updated.user.name} to ${role.toLowerCase()}.`,
    }, tx);
    return updated;
  });
}

async function removeMembership(tx: Prisma.TransactionClient, member: Awaited<ReturnType<typeof getMember>>) {
  await tx.projectMember.delete({ where: { id: member.id, role: member.role } });
  await tx.task.updateMany({
    where: { projectId: member.projectId, assigneeId: member.userId, status: { not: 'DONE' } },
    data: { assigneeId: null },
  });
}

export async function remove(scope: MembershipScope, memberId: string) {
  const { projectId, actorId } = scope;
  await prisma.$transaction(async (tx) => {
    await lockProject(tx, scope.projectId);
    const actor = await getActor(tx, scope);
    const member = await getMember(tx, projectId, memberId);
    if (member.role === 'OWNER') throw new ForbiddenError('The project owner cannot be removed');
    if (member.userId === actorId) throw new ValidationError('Use leave project to remove your own membership');
    assertAssignable(actor.role, member.role, 'You cannot remove a member with this role');
    await removeMembership(tx, member);
    await recordActivity({
      projectId, userId: actorId, action: 'removed a team member',
      details: 'Removed a member from the project and unassigned their open tasks.',
    }, tx);
  });
}

export async function leave(scope: MembershipScope) {
  await prisma.$transaction(async (tx) => {
    await lockProject(tx, scope.projectId);
    const actor = await getActor(tx, scope);
    if (actor.role === 'OWNER') throw new ForbiddenError('Transfer project ownership before leaving the project');
    await removeMembership(tx, actor);
    await recordActivity({
      projectId: scope.projectId, userId: scope.actorId, action: 'left the project',
      details: 'A team member left the project; their open tasks were unassigned.',
    }, tx);
  });
}

export async function transferOwnership(scope: MembershipScope, memberId: string) {
  const { projectId, actorId } = scope;
  return prisma.$transaction(async (tx) => {
    await lockProject(tx, scope.projectId);
    const actor = await getActor(tx, scope);
    if (actor.role !== 'OWNER') throw new ForbiddenError('Only the project owner can transfer ownership');
    const target = await getMember(tx, projectId, memberId);
    if (target.id === actor.id) return target;

    await tx.projectMember.update({ where: { id: actor.id, role: 'OWNER' }, data: { role: 'ADMIN' } });
    const updated = await tx.projectMember.update({
      where: { id: target.id, role: target.role }, data: { role: 'OWNER' }, include: memberInclude,
    });
    await tx.project.update({ where: { id: projectId }, data: { leadId: target.userId } });
    await recordActivity({
      projectId, userId: actorId, action: 'transferred project ownership',
      details: `Transferred project ownership to ${updated.user.name}.`,
    }, tx);
    return updated;
  });
}

export async function list(projectId: string, skip: number, limit: number) {
  const where = { projectId };
  const [members, totalCount] = await prisma.$transaction([
    prisma.projectMember.findMany({ where, include: memberInclude, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], skip, take: limit }),
    prisma.projectMember.count({ where }),
  ]);
  const taskCounts = await prisma.task.groupBy({
    by: ['assigneeId', 'status'],
    where: { projectId: where.projectId, assigneeId: { in: members.map((member) => member.userId) } },
    _count: true,
  });
  const countsByUser = new Map<string, { workload: number; completed: number }>();
  for (const group of taskCounts) {
    if (!group.assigneeId) continue;
    const counts = countsByUser.get(group.assigneeId) ?? { workload: 0, completed: 0 };
    counts.workload += group._count;
    if (group.status === 'DONE') counts.completed += group._count;
    countsByUser.set(group.assigneeId, counts);
  }
  const data = members.map((member) => ({
    ...member,
    ...(countsByUser.get(member.userId) ?? { workload: 0, completed: 0 }),
  }));
  return { data, totalCount };
}

export function availableUsers(projectId: string) {
  return prisma.user.findMany({
    where: { projectMemberships: { none: { projectId } } },
    select: { id: true, name: true, email: true, avatar: true, color: true },
    orderBy: { name: "asc" },
  });
}
