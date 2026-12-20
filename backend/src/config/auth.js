import './environment.js';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
const mode = z
  .enum(['development', 'test', 'production'])
  .parse(process.env.NODE_ENV);
const production = mode === 'production';
const dev = !production;
export const auth = z
  .object({
    secret: production
      ? z
          .string()
          .regex(
            /^[a-fA-F0-9]{64}$/,
            'Production requires a 32-byte random hex signing key',
          )
          .refine(
            (v) => new Set(v.toLowerCase()).size >= 8,
            'Use a randomly generated signing key',
          )
      : z.string().min(32),
    origin: z
      .url()
      .refine(
        (v) =>
          new URL(v).origin === v && (!production || v.startsWith('https://')),
      ),
    port: z.coerce.number().int().min(1).max(65535),
    accessSeconds: z.coerce.number().int().positive().max(3600),
    refreshSeconds: z.coerce.number().int().positive().max(2592000),
    secure: z.boolean(),
  })
  .parse({
    secret:
      process.env.JWT_SECRET ||
      (dev ? randomBytes(48).toString('hex') : undefined),
    origin:
      process.env.APP_ORIGIN || (dev ? 'http://localhost:5173' : undefined),
    port: process.env.PORT ?? 3000,
    accessSeconds: process.env.ACCESS_TTL_SECONDS ?? 900,
    refreshSeconds: process.env.REFRESH_TTL_SECONDS ?? 604800,
    secure: production,
  });
