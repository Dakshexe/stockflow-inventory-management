import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import { db } from '../config/database.js';
import { auth } from '../config/auth.js';
import { digest, opaque, signAccess, fault } from '../utils/security.js';
import { audit, publicFields, lockedToken } from '../repositories/auth.js';
const dummy = await bcrypt.hash(opaque(), 12);
export async function register({ email, name, password }) {
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    return await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email, name, passwordHash, role: 'VIEWER' },
        select: publicFields,
      });
      await audit(tx, 'REGISTER', user.id);
      return user;
    });
  } catch (error) {
    if (error.code === 'P2002') throw fault(409, 'EMAIL_IN_USE');
    throw error;
  }
}
async function issue(tx, userId, familyId, expiresAt) {
  const refresh = opaque();
  await tx.refreshToken.create({
    data: { userId, familyId, digest: digest(refresh), expiresAt },
  });
  return { refresh, expiresAt, accessToken: signAccess(userId, familyId) };
}
export async function login({ email, password }) {
  const user = await db.user.findUnique({ where: { email } });
  const valid = await bcrypt.compare(password, user?.passwordHash ?? dummy);
  if (!valid || !user?.active) {
    await audit(db, 'LOGIN_DENIED', user?.id ?? null, user?.id ?? randomUUID());
    throw fault(401, 'INVALID_CREDENTIALS');
  }
  return db.$transaction(async (tx) => {
    const [current] =
      await tx.$queryRaw`SELECT active FROM "User" WHERE id=${user.id}::uuid FOR SHARE`;
    if (!current?.active) throw fault(401, 'INVALID_CREDENTIALS');
    await audit(tx, 'LOGIN', user.id);
    return issue(
      tx,
      user.id,
      randomUUID(),
      new Date(Date.now() + auth.refreshSeconds * 1000),
    );
  });
}
/** Return rejection after commit so replay revocation survives the HTTP error. */
export async function changeSession(raw, logout = false) {
  const result =
    raw &&
    (await db.$transaction(
      async (tx) => {
        const token = await lockedToken(tx, digest(raw));
        if (!token) return null;
        const { familyId, userId, expiresAt } = token;
        if (logout || token.revokedAt || !token.user.active) {
          await tx.refreshToken.updateMany({
            where: { familyId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
          await audit(tx, logout ? 'LOGOUT' : 'REFRESH_DENIED', userId);
          return null;
        }
        if (expiresAt <= new Date()) return null;
        await tx.refreshToken.update({
          where: { id: token.id },
          data: { revokedAt: new Date() },
        });
        await audit(tx, 'REFRESH', userId);
        return issue(tx, userId, familyId, expiresAt);
      },
      { isolationLevel: 'ReadCommitted' },
    ));
  if (!logout && !result) throw fault(401, 'INVALID_SESSION');
  return result;
}
