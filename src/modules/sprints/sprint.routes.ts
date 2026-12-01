import type { Router } from "express";

import * as sprintController from "./sprint.controller.js";
import { projectScopeQuery } from "../../http/requestSchemas.js";
import { completeSprintBody, createSprintBody, updateSprintBody, sprintStatusBody } from "./sprint.schemas.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { requireProjectPermission } from "../../middleware/authorize.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { projectIdFromSprint } from "./sprint.scope.js";

export const registerSprintsRoutes = (router: Router): void => {
  router.get("/api/sprints", validateRequest({ query: projectScopeQuery }), requireProjectPermission("project.read", projectIdFromSprint), asyncHandler(sprintController.getAllSprints));
  router.get("/api/sprints/:id", requireProjectPermission("project.read", projectIdFromSprint), asyncHandler(sprintController.getSprintById));
  router.post("/api/sprints", validateRequest({ body: createSprintBody }), requireProjectPermission("sprint.manage", projectIdFromSprint), asyncHandler(sprintController.createSprint));
  router.put("/api/sprints/:id", requireProjectPermission("sprint.manage", projectIdFromSprint), validateRequest({ body: updateSprintBody }), asyncHandler(sprintController.updateSprint));
  router.patch("/api/sprints/:id/status", requireProjectPermission("sprint.manage", projectIdFromSprint), validateRequest({ body: sprintStatusBody }), asyncHandler(sprintController.updateSprintStatus));
  router.post("/api/sprints/:id/complete", requireProjectPermission("sprint.manage", projectIdFromSprint), validateRequest({ body: completeSprintBody }), asyncHandler(sprintController.completeSprint));
  router.delete("/api/sprints/:id", requireProjectPermission("sprint.manage", projectIdFromSprint), asyncHandler(sprintController.deleteSprint));
};
