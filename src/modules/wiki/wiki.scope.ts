import type { ProjectIdResolver } from "../../types/authorization.js";
import { prisma } from "../../config/prisma.js";
import { projectIdFromRequest } from "../../middleware/authorize.js";

export const projectIdFromWiki: ProjectIdResolver = async (req) =>
  req.params.id
    ? (
        await prisma.wikiPage.findUnique({
          where: { id: req.params.id },
          select: { projectId: true },
        })
      )?.projectId
    : projectIdFromRequest(req);
