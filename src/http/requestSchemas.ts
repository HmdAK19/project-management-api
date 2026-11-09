import { z } from 'zod';

const id = z.string().trim().min(1).max(100);
const optionalId = id.nullish();
const taskStatus = z.enum(['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE']);
const taskPriority = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
const taskType = z.enum(['BUG', 'STORY', 'TASK', 'EPIC']);

const taskFields = {
  title: z.string().trim().min(1).max(240),
  description: z.string().max(20_000).optional(),
  status: taskStatus.optional(),
  priority: taskPriority.optional(),
  type: taskType.optional(),
  assigneeId: optionalId,
  sprintId: optionalId,
  boardId: optionalId,
  columnId: optionalId,
  loggedTime: z.number().nonnegative().max(1_000_000).optional(),
  estimatedTime: z.number().nonnegative().max(1_000_000).optional(),
  labels: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
  dueDate: z.string().max(50).nullish(),
};

export const createTaskBody = z.object({
  ...taskFields,
  projectId: id,
  subtasks: z.array(z.object({ title: z.string().trim().min(1).max(240), isDone: z.boolean().optional() })).max(100).optional(),
  comments: z.array(z.object({ content: z.string().trim().min(1).max(10_000), createdAt: z.string().optional() })).max(100).optional(),
}).strict();

export const updateTaskBody = z.object(taskFields).partial().strict();
export const moveTaskBody = z.object({
  targetColumnId: id,
  targetOrder: z.number().int().nonnegative(),
}).strict();

const boardColumn = z.object({
  id: id.optional(),
  name: z.string().trim().min(1).max(120),
  status: taskStatus,
  order: z.number().int().nonnegative().optional(),
}).strict();

export const updateBoardBody = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  description: z.string().max(5_000).nullish(),
  columns: z.array(boardColumn).max(50).optional(),
}).strict();

export const completeSprintBody = z.object({ moveToSprintId: id.optional() }).strict();

export const createActivityBody = z.object({
  projectId: id,
  action: z.string().trim().min(1).max(200),
  details: z.string().max(5_000).optional(),
  taskId: optionalId,
  taskKey: z.string().max(100).nullish(),
}).strict();

export const loginBody = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
}).strict();

export const registerBody = loginBody.extend({
  name: z.string().trim().min(2).max(100),
  confirmPassword: z.string().min(8).max(128),
}).refine((input) => input.password === input.confirmPassword, {
  message: 'Password confirmation does not match',
  path: ['confirmPassword'],
});

const projectFields = {
  name: z.string().trim().min(2).max(160),
  key: z.string().trim().toUpperCase().regex(/^[\p{L}\p{N}][\p{L}\p{N}_-]{1,19}$/u),
  category: z.string().trim().max(120).optional(),
  description: z.string().max(10_000).optional(),
  rgb: z.string().regex(/^#[0-9A-F]{6}$/i).optional(),
};
export const createProjectBody = z.object(projectFields).strict();
export const updateProjectBody = z.object(projectFields).partial().strict();

const projectRole = z.enum(['ADMIN', 'MEMBER', 'VIEWER']);
export const addMemberBody = z.object({ userId: id, role: projectRole.optional() }).strict();
export const updateMemberBody = z.object({ role: projectRole }).strict();

export const createBoardBody = z.object({
  projectId: id.optional(),
  name: z.string().trim().min(1).max(160).optional(),
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().max(5_000).optional(),
  columns: z.array(boardColumn.omit({ id: true })).max(50).optional(),
}).strict().refine((input) => Boolean(input.name || input.title), {
  message: 'Board name is required',
  path: ['name'],
});

export const columnBody = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  name: z.string().trim().min(1).max(120).optional(),
}).strict().refine((input) => Boolean(input.title || input.name), {
  message: 'Column title is required',
  path: ['title'],
});
export const moveColumnBody = z.object({ order: z.number().int().nonnegative() }).strict();
export const bulkSprintBody = z.object({
  projectId: id,
  taskIds: z.array(id).min(1).max(500),
  sprintId: optionalId,
}).strict();
export const subtaskBody = z.object({ title: z.string().trim().min(1).max(240) }).strict();
export const commentBody = z.object({ content: z.string().trim().min(1).max(10_000) }).strict();

const sprintFields = {
  name: z.string().trim().min(1).max(160),
  status: z.enum(['ACTIVE', 'FUTURE', 'COMPLETED']).optional(),
  startDate: z.string().max(50).nullish(),
  endDate: z.string().max(50).nullish(),
  goal: z.string().max(5_000).nullish(),
};
export const createSprintBody = z.object({ projectId: id, ...sprintFields }).strict();
export const updateSprintBody = z.object(sprintFields).partial().strict();
export const sprintStatusBody = z.object({ status: z.enum(['ACTIVE', 'FUTURE', 'COMPLETED']) }).strict();

const wikiFields = {
  title: z.string().trim().min(1).max(240),
  content: z.string().max(100_000).optional(),
  slug: z.string().trim().max(240).optional(),
  type: z.enum(['WIKI', 'SPEC', 'MEETING_NOTE', 'DECISION', 'GENERAL']).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED']).optional(),
};
export const createWikiBody = z.object({ projectId: id, ...wikiFields }).strict();
export const updateWikiBody = z.object(wikiFields).partial().strict();
