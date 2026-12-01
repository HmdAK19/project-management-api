import { z } from 'zod';

export const columnBody = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  name: z.string().trim().min(1).max(120).optional(),
}).strict().refine((input) => Boolean(input.title || input.name), {
  message: 'Column title is required',
  path: ['title'],
});

export const moveColumnBody = z.object({ order: z.number().int().nonnegative() }).strict();
