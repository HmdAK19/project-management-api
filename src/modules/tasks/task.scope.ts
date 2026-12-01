import type { ProjectIdResolver } from "../../types/authorization.js";
import { prisma } from "../../config/prisma.js";
import { projectIdFromRequest } from "../../middleware/authorize.js";

export const projectIdFromTask: ProjectIdResolver = async (req) =>
  req.params.id || req.params.taskId
    ? (
        await prisma.task.findUnique({
          where: { id: req.params.id || req.params.taskId },
          select: { projectId: true },
        })
      )?.projectId
    : projectIdFromRequest(req);
