import type { Router } from "express";

import * as projectController from "./project.controller.js";
import { paginationQuery } from "../../http/requestSchemas.js";
import { createProjectBody, updateProjectBody } from "./project.schemas.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { requireProjectPermission } from "../../middleware/authorize.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { projectIdFromProject } from "./project.scope.js";

export const registerProjectsRoutes = (router: Router): void => {
  router.get("/api/projects", validateRequest({ query: paginationQuery }), asyncHandler(projectController.getAllProjects));
  router.post("/api/projects", validateRequest({ body: createProjectBody }), asyncHandler(projectController.createProject));
  router.get("/api/projects/:id", requireProjectPermission("project.read", projectIdFromProject), asyncHandler(projectController.getProjectById));
  router.put("/api/projects/:id", requireProjectPermission("project.update", projectIdFromProject), validateRequest({ body: updateProjectBody }), asyncHandler(projectController.updateProject));
  router.delete("/api/projects/:id", requireProjectPermission("project.delete", projectIdFromProject), asyncHandler(projectController.deleteProject));
};
