export const publicFields = { id: true, name: true, email: true, role: true };
export function audit(tx, action, actorId, entityId = actorId) {
  return tx.auditLog.create({
    data: {
      action,
      actorId,
      entityId,
      entityType: actorId ? 'User' : 'AuthAttempt',
    },
  });
}
/** All mutation paths acquire the same family lock, then reread at READ COMMITTED. */
export async function lockedToken(tx, digest) {
  const match = await tx.refreshToken.findUnique({
    where: { digest },
    select: { familyId: true, userId: true },
  });
  if (!match) return null;
  await tx.$queryRaw`SELECT id FROM "User" WHERE id=${match.userId}::uuid FOR SHARE`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${match.familyId}, 0))`;
  return tx.refreshToken.findUnique({
    where: { digest },
    include: { user: { select: { ...publicFields, active: true } } },
  });
}
