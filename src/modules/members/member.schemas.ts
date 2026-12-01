import { z } from 'zod';
import { id } from '../../http/requestSchemas.js';

const projectRole = z.enum(['ADMIN', 'MEMBER', 'VIEWER']);

export const addMemberBody = z.object({ userId: id, role: projectRole.optional() }).strict();

export const updateMemberBody = z.object({ role: projectRole }).strict();
