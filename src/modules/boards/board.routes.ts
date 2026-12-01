import type { Router } from "express";

import * as boardController from "./board.controller.js";
import { projectScopeQuery } from "../../http/requestSchemas.js";
import { updateBoardBody, createBoardBody } from "./board.schemas.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { projectIdFromParam, projectIdFromRequest, requireProjectPermission } from "../../middleware/authorize.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { projectIdFromBoard } from "./board.scope.js";

export const registerBoardsRoutes = (router: Router): void => {
  router.get("/api/projects/:projectId/boards", requireProjectPermission("project.read", projectIdFromParam), asyncHandler(boardController.getBoards));
  router.post("/api/projects/:projectId/boards", requireProjectPermission("board.manage", projectIdFromParam), validateRequest({ body: createBoardBody }), asyncHandler(boardController.createBoard));
  router.get("/api/boards", validateRequest({ query: projectScopeQuery }), requireProjectPermission("project.read", projectIdFromRequest), asyncHandler(boardController.getBoards));
  router.post("/api/boards", validateRequest({ body: createBoardBody }), requireProjectPermission("board.manage", projectIdFromRequest), asyncHandler(boardController.createBoard));
  router.get("/api/boards/:id", requireProjectPermission("project.read", projectIdFromBoard), asyncHandler(boardController.getBoardById));
  router.put("/api/boards/:id", requireProjectPermission("board.manage", projectIdFromBoard), validateRequest({ body: updateBoardBody }), asyncHandler(boardController.updateBoard));
  router.delete("/api/boards/:id", requireProjectPermission("board.manage", projectIdFromBoard), asyncHandler(boardController.deleteBoard));
  router.post("/api/boards/:id/favorite", requireProjectPermission("board.manage", projectIdFromBoard), asyncHandler(boardController.toggleFavorite));
};
