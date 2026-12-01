import type { Router } from "express";

import * as wikiController from "./wiki.controller.js";
import { paginationQuery, projectScopeQuery } from "../../http/requestSchemas.js";
import { createWikiBody, updateWikiBody } from "./wiki.schemas.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { requireProjectPermission } from "../../middleware/authorize.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { projectIdFromWiki } from "./wiki.scope.js";

export const registerWikiRoutes = (router: Router): void => {
  router.get("/api/wiki", validateRequest({ query: projectScopeQuery.extend(paginationQuery.shape) }), requireProjectPermission("project.read", projectIdFromWiki), asyncHandler(wikiController.getWikiPages));
  router.get("/api/wiki/:id", requireProjectPermission("project.read", projectIdFromWiki), asyncHandler(wikiController.getWikiPageById));
  router.post("/api/wiki", validateRequest({ body: createWikiBody }), requireProjectPermission("document.manage", projectIdFromWiki), asyncHandler(wikiController.createWikiPage));
  router.put("/api/wiki/:id", requireProjectPermission("document.manage", projectIdFromWiki), validateRequest({ body: updateWikiBody }), asyncHandler(wikiController.updateWikiPage));
  router.delete("/api/wiki/:id", requireProjectPermission("document.manage", projectIdFromWiki), asyncHandler(wikiController.deleteWikiPage));
};
