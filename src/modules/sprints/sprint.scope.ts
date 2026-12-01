import type { ProjectIdResolver } from "../../types/authorization.js";
import { prisma } from "../../config/prisma.js";
import { projectIdFromRequest } from "../../middleware/authorize.js";

export const projectIdFromSprint: ProjectIdResolver = async (req) =>
  req.params.id
    ? (
        await prisma.sprint.findUnique({
          where: { id: req.params.id },
          select: { projectId: true },
        })
      )?.projectId ?? undefined
    : projectIdFromRequest(req);
