import { z } from 'zod';
const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const password = z
  .string()
  .min(1)
  .refine((v) => Buffer.byteLength(v) <= 72);
export const loginSchema = z.strictObject({ email, password });
export const registerSchema = loginSchema.extend({
  name: z.string().trim().min(1).max(100),
  password: password.refine((v) => v.length >= 12),
});
