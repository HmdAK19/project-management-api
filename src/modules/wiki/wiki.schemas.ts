import { z } from 'zod';
import { id } from '../../http/requestSchemas.js';

const wikiFields = {
  title: z.string().trim().min(1).max(240),
  content: z.string().max(100_000).optional(),
  slug: z.string().trim().max(240).optional(),
  type: z.enum(['WIKI', 'SPEC', 'MEETING_NOTE', 'DECISION', 'GENERAL']).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED']).optional(),
};

export const createWikiBody = z.object({ projectId: id, ...wikiFields }).strict();

export const updateWikiBody = z.object(wikiFields).partial().strict();
