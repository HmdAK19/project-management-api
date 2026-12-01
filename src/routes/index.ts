import { Router } from "express";
import { ValidationError } from "../domain/errors/appError.js";
import { authenticate } from "../middleware/authenticate.js";
import { registerAuthRoutes } from "../modules/auth/auth.routes.js";
import { registerProjectsRoutes } from "../modules/projects/project.routes.js";
import { registerMembersRoutes } from "../modules/members/member.routes.js";
import { registerBoardsRoutes } from "../modules/boards/board.routes.js";
import { registerColumnsRoutes } from "../modules/columns/column.routes.js";
import { registerTasksRoutes } from "../modules/tasks/task.routes.js";
import { registerSprintsRoutes } from "../modules/sprints/sprint.routes.js";
import { registerActivityRoutes } from "../modules/activity/activity.routes.js";
import { registerWikiRoutes } from "../modules/wiki/wiki.routes.js";

const router = Router();

for (const name of ["id", "projectId", "boardId", "columnId", "memberId", "taskId", "subtaskId", "commentId"]) {
  router.param(name, (_req, _res, next, value: string) => {
    if (!value.trim() || value.length > 100) {
      next(new ValidationError("Invalid resource identifier"));
      return;
    }
    next();
  });
}

registerAuthRoutes(router);
router.use("/api", authenticate);
registerProjectsRoutes(router);
registerMembersRoutes(router);
registerBoardsRoutes(router);
registerColumnsRoutes(router);
registerTasksRoutes(router);
registerSprintsRoutes(router);
registerActivityRoutes(router);
registerWikiRoutes(router);

export default router;
