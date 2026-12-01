import type { ProjectIdResolver } from "../../types/authorization.js";
import { prisma } from "../../config/prisma.js";

export const projectIdFromBoard: ProjectIdResolver = async (req) =>
  (
    await prisma.board.findUnique({
      where: { id: req.params.id },
      select: { projectId: true },
    })
  )?.projectId;
