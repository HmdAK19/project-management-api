import type { ProjectIdResolver } from "../../types/authorization.js";
import { prisma } from "../../config/prisma.js";
import { projectIdFromRequest } from "../../middleware/authorize.js";

export const projectIdFromActivity: ProjectIdResolver = async (req) =>
  req.params.id
    ? (
        await prisma.activityLog.findUnique({
          where: { id: req.params.id },
          select: { projectId: true },
        })
      )?.projectId ?? undefined
    : projectIdFromRequest(req);
