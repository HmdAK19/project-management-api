import type { Request, Response } from 'express';
import { getProjectScope } from '../../http/projectScope.js';
import * as wiki from './wiki.service.js';
import { getPagination, paginated } from '../../utils/pagination.js';

export async function getWikiPages(req: Request, res: Response): Promise<void> {
  const { limit, page, skip } = getPagination(req.query);
  const [pages, totalCount] = await wiki.list(getProjectScope(req), skip, limit);
  res.json({ success: true, data: paginated(pages, page, limit, totalCount) });
}

export async function getWikiPageById(req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await wiki.get(getProjectScope(req), req.params.id) });
}

export async function createWikiPage(req: Request, res: Response): Promise<void> {
  const page = await wiki.create(getProjectScope(req), req.body);
  res.status(201).json({ success: true, data: page });
}

export async function updateWikiPage(req: Request, res: Response): Promise<void> {
  const page = await wiki.update(getProjectScope(req), req.params.id, req.body);
  res.json({ success: true, data: page });
}

export async function deleteWikiPage(req: Request, res: Response): Promise<void> {
  await wiki.remove(getProjectScope(req), req.params.id);
  res.json({ success: true, message: 'Wiki page deleted' });
}
