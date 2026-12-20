import { db } from '../config/database.js';
import { verifyAccess, fault } from '../utils/security.js';
import { publicFields } from '../repositories/auth.js';
export const validate = (schema) => (req, res, next) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) throw fault(400, 'INVALID_INPUT');
  req.body = parsed.data;
  next();
};
export async function authenticate(req, res, next) {
  const token = /^Bearer ([^ ]+)$/i.exec(req.get('Authorization') ?? '')?.[1];
  const { sub, sid } = verifyAccess(token);
  const user = await db.user.findFirst({
    where: {
      id: sub,
      active: true,
      tokens: {
        some: { familyId: sid, revokedAt: null, expiresAt: { gt: new Date() } },
      },
    },
    select: publicFields,
  });
  if (!user) throw fault(401, 'UNAUTHENTICATED');
  req.user = user;
  req.familyId = sid;
  next();
}
const permissions = {
  ADMIN: ['read', 'catalog', 'stock', 'users', 'roles', 'audit'],
  MANAGER: ['read', 'catalog', 'stock'],
  VIEWER: ['read'],
};
export const authorize = (permission) => (req, res, next) => {
  if (!req.user) throw fault(401, 'UNAUTHENTICATED');
  if (!permissions[req.user.role]?.includes(permission))
    throw fault(403, 'FORBIDDEN');
  next();
};
