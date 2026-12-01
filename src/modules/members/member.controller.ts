import type { Request, Response } from 'express';
import { getActorId, getProjectScope } from '../../http/projectScope.js';
import * as membership from './membership.service.js';
import { getPagination, paginated } from '../../utils/pagination.js';

function scope(req: Request) {
  return { projectId: getProjectScope(req), actorId: getActorId(req) };
}

export async function getProjectMembers(req: Request, res: Response): Promise<void> {
  const { limit, page, skip } = getPagination(req.query);
  const { data, totalCount } = await membership.list(getProjectScope(req), skip, limit);
  res.json({ success: true, data: paginated(data, page, limit, totalCount) });
}

export async function getAvailableProjectUsers(req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await membership.availableUsers(getProjectScope(req)) });
}

export async function addProjectMember(req: Request, res: Response): Promise<void> {
  const member = await membership.add(scope(req), req.body.userId, req.body.role);
  res.status(201).json({ success: true, data: { ...member, workload: 0, completed: 0 } });
}

export async function updateProjectMember(req: Request, res: Response): Promise<void> {
  const member = await membership.update(scope(req), req.params.memberId, req.body.role);
  res.json({ success: true, data: member });
}

export async function removeProjectMember(req: Request, res: Response): Promise<void> {
  await membership.remove(scope(req), req.params.memberId);
  res.status(204).send();
}

export async function leaveProject(req: Request, res: Response): Promise<void> {
  await membership.leave(scope(req));
  res.status(204).send();
}

export async function transferProjectOwnership(req: Request, res: Response): Promise<void> {
  const member = await membership.transferOwnership(scope(req), req.params.memberId);
  res.json({ success: true, data: member });
}
