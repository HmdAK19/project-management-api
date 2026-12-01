import type { Router } from "express";

import * as memberController from "./member.controller.js";
import { paginationQuery } from "../../http/requestSchemas.js";
import { addMemberBody, updateMemberBody } from "./member.schemas.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { projectIdFromParam, requireProjectPermission } from "../../middleware/authorize.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

export const registerMembersRoutes = (router: Router): void => {
  router.get("/api/projects/:projectId/members", requireProjectPermission("project.read", projectIdFromParam), validateRequest({ query: paginationQuery }), asyncHandler(memberController.getProjectMembers));
  router.get("/api/projects/:projectId/members/available", requireProjectPermission("member.manage", projectIdFromParam), asyncHandler(memberController.getAvailableProjectUsers));
  router.post("/api/projects/:projectId/members", requireProjectPermission("member.manage", projectIdFromParam), validateRequest({ body: addMemberBody }), asyncHandler(memberController.addProjectMember));
  router.delete("/api/projects/:projectId/members/me", requireProjectPermission("project.read", projectIdFromParam), asyncHandler(memberController.leaveProject));
  router.patch("/api/projects/:projectId/members/:memberId", requireProjectPermission("member.manage", projectIdFromParam), validateRequest({ body: updateMemberBody }), asyncHandler(memberController.updateProjectMember));
  router.delete("/api/projects/:projectId/members/:memberId", requireProjectPermission("member.manage", projectIdFromParam), asyncHandler(memberController.removeProjectMember));
  router.post("/api/projects/:projectId/members/:memberId/transfer-ownership", requireProjectPermission("project.delete", projectIdFromParam), asyncHandler(memberController.transferProjectOwnership));
};
