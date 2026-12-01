import type { Request, Response } from 'express';
import { getProjectScope } from '../../http/projectScope.js';
import * as columns from './column.service.js';

function scope(req: Request) {
  return { projectId: getProjectScope(req), boardId: req.params.boardId };
}

export async function getColumns(req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await columns.list(scope(req)) });
}

export async function createColumn(req: Request, res: Response): Promise<void> {
  const column = await columns.create(scope(req), req.body.title || req.body.name);
  res.status(201).json({ success: true, data: column });
}

export async function updateColumn(req: Request, res: Response): Promise<void> {
  const column = await columns.update(scope(req), req.params.columnId, req.body.title || req.body.name);
  res.json({ success: true, data: column });
}

export async function deleteColumn(req: Request, res: Response): Promise<void> {
  await columns.remove(scope(req), req.params.columnId);
  res.json({ success: true, message: 'Column deleted' });
}

export async function moveColumn(req: Request, res: Response): Promise<void> {
  const ordered = await columns.move(scope(req), req.params.columnId, req.body.order);
  res.json({ success: true, data: ordered });
}
