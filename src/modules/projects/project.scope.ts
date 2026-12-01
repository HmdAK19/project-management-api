import type { ProjectIdResolver } from "../../types/authorization.js";

export const projectIdFromProject: ProjectIdResolver = (req) =>
  req.params.id;
