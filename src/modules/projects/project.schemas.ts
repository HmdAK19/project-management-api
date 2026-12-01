import { z } from 'zod';

const projectFields = {
  name: z.string().trim().min(2).max(160),
  key: z.string().trim().toUpperCase().regex(/^[\p{L}\p{N}][\p{L}\p{N}_-]{1,19}$/u),
  category: z.string().trim().max(120).optional(),
  description: z.string().max(10_000).optional(),
  rgb: z.string().regex(/^#[0-9A-F]{6}$/i).optional(),
};

export const createProjectBody = z.object(projectFields).strict();

export const updateProjectBody = z.object(projectFields).partial().strict();
