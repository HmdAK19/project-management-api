import { getProjectScope } from '../../http/projectScope.js';
import { Request, Response } from 'express';
import { boardService } from './board.service.js';

/**
 * GET /api/boards?projectId=xxx
 */
export async function getBoards(req: Request, res: Response): Promise<void> {
  const data = await boardService.list(getProjectScope(req));
  res.json({ success: true, data: req.params.projectId ? { boards: data, total: data.length } : data });
}

/**
 * GET /api/boards/:id
 */
export async function getBoardById(req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await boardService.get(getProjectScope(req), req.params.id) });
}

/**
 * POST /api/boards
 */
export async function createBoard(req: Request, res: Response): Promise<void> {
  const board = await boardService.create(getProjectScope(req), req.body);
  res.status(201).json({ success: true, data: board });
}

/**
 * PUT /api/boards/:id
 */
export async function updateBoard(req: Request, res: Response): Promise<void> {
  const board = await boardService.update(getProjectScope(req), req.params.id, req.body);
  res.json({ success: true, data: board });
}

/**
 * DELETE /api/boards/:id
 */
export async function deleteBoard(req: Request, res: Response): Promise<void> {
  await boardService.delete(getProjectScope(req), req.params.id);
  res.json({ success: true, message: 'Board deleted' });
}

/**
 * POST /api/boards/:id/favorite
 */
export async function toggleFavorite(req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await boardService.toggleFavorite(getProjectScope(req), req.params.id) });
}
