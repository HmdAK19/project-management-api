import { z } from 'zod';

export const loginBody = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
}).strict();

export const registerBody = loginBody.extend({
  password: loginBody.shape.password.refine((password) => Buffer.byteLength(password) <= 72, {
    message: "Password must be at most 72 UTF-8 bytes",
  }),
  name: z.string().trim().min(2).max(100),
  confirmPassword: z.string().min(8).max(128),
}).refine((input) => input.password === input.confirmPassword, {
  message: 'Password confirmation does not match',
  path: ['confirmPassword'],
});
