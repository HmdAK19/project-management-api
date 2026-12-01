import type { Router } from "express";

import * as activityController from "./activity.controller.js";
import { createActivityBody, activityListQuery } from "./activity.schemas.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { requireProjectPermission } from "../../middleware/authorize.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { projectIdFromActivity } from "./activity.scope.js";

export const registerActivityRoutes = (router: Router): void => {
  router.get("/api/activity", validateRequest({ query: activityListQuery }), requireProjectPermission("activity.read", projectIdFromActivity), asyncHandler(activityController.getActivityLogs));
  router.post("/api/activity", validateRequest({ body: createActivityBody }), requireProjectPermission("task.manage", projectIdFromActivity), asyncHandler(activityController.createActivityLog));
  router.delete("/api/activity/:id", requireProjectPermission("project.update", projectIdFromActivity), asyncHandler(activityController.deleteActivityLog));
};
