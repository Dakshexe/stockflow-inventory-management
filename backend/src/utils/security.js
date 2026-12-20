import { randomBytes, createHash } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { auth } from '../config/auth.js';
export const fault = (status, code) =>
  Object.assign(new Error(code), { status, code });
export const opaque = () => randomBytes(32).toString('base64url');
export const digest = (value) =>
  createHash('sha256').update(value).digest('hex');
const options = { issuer: 'stockflow', audience: 'stockflow-api' };
export function signAccess(sub, sid) {
  return jwt.sign({ sub, sid }, auth.secret, {
    ...options,
    algorithm: 'HS256',
    expiresIn: auth.accessSeconds,
  });
}
export function verifyAccess(value) {
  try {
    return z
      .object({
        sub: z.uuid(),
        sid: z.uuid(),
        exp: z.number().int(),
        iat: z.number().int(),
      })
      .parse(
        jwt.verify(value, auth.secret, { ...options, algorithms: ['HS256'] }),
      );
  } catch {
    throw fault(401, 'UNAUTHENTICATED');
  }
}
