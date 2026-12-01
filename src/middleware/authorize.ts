import type { NextFunction, Request, Response } from "express";

import { hasProjectPermission } from "../domain/authorization.js";
import { prisma } from "../config/prisma.js";
import { ForbiddenError, NotFoundError } from "../domain/errors/appError.js";
import type {
  ProjectIdResolver,
  ProjectPermission,
  ProjectRole,
} from "../types/authorization.js";

export const requireProjectPermission =
  (permission: ProjectPermission, resolveProjectId: ProjectIdResolver) =>
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) throw new ForbiddenError();
      const projectId = await resolveProjectId(req);
      if (!projectId) throw new NotFoundError("Project", "unknown");

      const membership = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: {
            projectId,
            userId: req.auth.id,
          },
        },
        select: { role: true },
      });
      if (
        !membership ||
        !hasProjectPermission(membership.role as ProjectRole, permission)
      ) {
        throw new ForbiddenError(
          "You do not have permission to perform this action",
        );
      }
      req.authorizedProjectId = projectId;
      next();
    } catch (error) {
      next(error);
    }
  };

export const projectIdFromParam: ProjectIdResolver = (req) =>
  req.params.projectId;

function requestProjectId(req: Request): string | undefined {
  const value = req.method === "GET" || req.method === "HEAD" ? req.query.projectId : req.body?.projectId;
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export const projectIdFromRequest: ProjectIdResolver = requestProjectId;
