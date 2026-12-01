import type { Router } from "express";

import * as taskController from "./task.controller.js";
import { subtaskBody, commentBody, taskListQuery, createTaskBody, updateTaskBody, moveTaskBody, bulkSprintBody } from "./task.schemas.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { requireProjectPermission } from "../../middleware/authorize.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { projectIdFromTask } from "./task.scope.js";

export const registerTasksRoutes = (router: Router): void => {
  router.get("/api/tasks", validateRequest({ query: taskListQuery }), requireProjectPermission("project.read", projectIdFromTask), asyncHandler(taskController.getTasks));
  router.post("/api/tasks/bulk-sprint", validateRequest({ body: bulkSprintBody }), requireProjectPermission("task.manage", projectIdFromTask), asyncHandler(taskController.bulkAssignSprint));
  router.get("/api/tasks/:id", requireProjectPermission("project.read", projectIdFromTask), asyncHandler(taskController.getTaskById));
  router.post("/api/tasks", validateRequest({ body: createTaskBody }), requireProjectPermission("task.manage", projectIdFromTask), asyncHandler(taskController.createTask));
  router.put("/api/tasks/:id", requireProjectPermission("task.manage", projectIdFromTask), validateRequest({ body: updateTaskBody }), asyncHandler(taskController.updateTask));
  router.delete("/api/tasks/:id", requireProjectPermission("task.manage", projectIdFromTask), asyncHandler(taskController.deleteTask));
  router.patch("/api/tasks/:id/move", requireProjectPermission("task.manage", projectIdFromTask), validateRequest({ body: moveTaskBody }), asyncHandler(taskController.moveTask));
  router.post("/api/tasks/:taskId/subtasks", requireProjectPermission("task.manage", projectIdFromTask), validateRequest({ body: subtaskBody }), asyncHandler(taskController.addSubtask));
  router.patch("/api/tasks/:taskId/subtasks/:subtaskId/toggle", requireProjectPermission("task.manage", projectIdFromTask), asyncHandler(taskController.toggleSubtask));
  router.delete("/api/tasks/:taskId/subtasks/:subtaskId", requireProjectPermission("task.manage", projectIdFromTask), asyncHandler(taskController.deleteSubtask));
  router.post("/api/tasks/:taskId/comments", requireProjectPermission("task.manage", projectIdFromTask), validateRequest({ body: commentBody }), asyncHandler(taskController.addComment));
  router.delete("/api/tasks/:taskId/comments/:commentId", requireProjectPermission("task.manage", projectIdFromTask), asyncHandler(taskController.deleteComment));
};
