import type { Request, Response } from 'express';
import { getActorId, getProjectScope } from '../../http/projectScope.js';
import { activityListQuery } from './activity.schemas.js';
import * as activity from './activity.service.js';

export async function getActivityLogs(req: Request, res: Response): Promise<void> {
  const logs = await activity.list(getProjectScope(req), activityListQuery.parse(req.query));
  res.json({ success: true, data: logs });
}

export async function createActivityLog(req: Request, res: Response): Promise<void> {
  const log = await activity.create(getProjectScope(req), getActorId(req), req.body);
  res.status(201).json({ success: true, data: log });
}

export async function deleteActivityLog(req: Request, res: Response): Promise<void> {
  await activity.remove(getProjectScope(req), req.params.id);
  res.json({ success: true, message: 'Activity log deleted' });
}
