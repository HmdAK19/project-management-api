import type { Router } from "express";

import * as authController from "./auth.controller.js";
import { loginBody, registerBody } from "./auth.schemas.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

export const registerAuthRoutes = (router: Router): void => {
  router.post("/api/auth/login", validateRequest({ body: loginBody }), asyncHandler(authController.login));
  router.post("/api/auth/register", validateRequest({ body: registerBody }), asyncHandler(authController.register));
  router.post("/api/auth/refresh", asyncHandler(authController.refresh));
  router.post("/api/auth/logout", asyncHandler(authController.logout));
};
