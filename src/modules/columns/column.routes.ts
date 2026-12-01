import type { Router } from "express";

import * as columnController from "./column.controller.js";
import { columnBody, moveColumnBody } from "./column.schemas.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { projectIdFromParam, requireProjectPermission } from "../../middleware/authorize.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

export const registerColumnsRoutes = (router: Router): void => {
  router.get("/api/projects/:projectId/boards/:boardId/columns", requireProjectPermission("project.read", projectIdFromParam), asyncHandler(columnController.getColumns));
  router.post("/api/projects/:projectId/boards/:boardId/columns", requireProjectPermission("board.manage", projectIdFromParam), validateRequest({ body: columnBody }), asyncHandler(columnController.createColumn));
  router.patch("/api/projects/:projectId/boards/:boardId/columns/:columnId", requireProjectPermission("board.manage", projectIdFromParam), validateRequest({ body: columnBody }), asyncHandler(columnController.updateColumn));
  router.delete("/api/projects/:projectId/boards/:boardId/columns/:columnId", requireProjectPermission("board.manage", projectIdFromParam), asyncHandler(columnController.deleteColumn));
  router.post("/api/projects/:projectId/boards/:boardId/columns/:columnId/move", requireProjectPermission("board.manage", projectIdFromParam), validateRequest({ body: moveColumnBody }), asyncHandler(columnController.moveColumn));
};
