import { db } from '../config/database.js';
import { fault } from '../utils/security.js';
import { publicFields } from './auth.js';
import { bounds, pageMeta } from '../validators/insights.js';
const userFields = {
  ...publicFields,
  active: true,
  createdAt: true,
  updatedAt: true,
};
const auditFields = {
  id: true,
  actorId: true,
  actor: { select: { id: true, name: true } },
  action: true,
  entityType: true,
  entityId: true,
  createdAt: true,
};
function safeMetadata(raw) {
  const result = {};
  if (!raw || typeof raw !== 'object') return result;
  for (const key of ['previousQuantity', 'updatedQuantity', 'delta'])
    if (Number.isInteger(raw[key])) result[key] = raw[key];
  for (const key of ['previousActive', 'active'])
    if (typeof raw[key] === 'boolean') result[key] = raw[key];
  for (const key of ['role', 'previousRole'])
    if (['ADMIN', 'MANAGER', 'VIEWER'].includes(raw[key]))
      result[key] = raw[key];
  if (['IN', 'OUT', 'ADJUSTMENT'].includes(raw.type)) result.type = raw.type;
  if (
    typeof raw.productId === 'string' &&
    /^[a-f0-9-]{36}$/i.test(raw.productId)
  )
    result.productId = raw.productId;
  if (Array.isArray(raw.fields))
    result.fields = raw.fields.filter((k) =>
      [
        'name',
        'sku',
        'description',
        'categoryId',
        'supplierId',
        'costPrice',
        'sellingPrice',
        'reorderLevel',
        'email',
        'contactPerson',
        'phone',
        'address',
        'archivedAt',
      ].includes(k),
    );
  return result;
}
export async function directory(kind, q) {
  const users = kind === 'users',
    model = users ? db.user : db.auditLog;
  const where = users
    ? {
        role: q.role,
        active: q.active === undefined ? undefined : q.active === 'true',
      }
    : {
        actorId: q.actorId,
        action: q.action,
        entityId: q.entityId,
        entityType: q.entityType,
        createdAt: bounds(q),
      };
  if (q.q) {
    const match = {
      contains: q.q.replace(/[\\%_]/g, '\\$&'),
      mode: 'insensitive',
    };
    where.OR = users
      ? [{ name: match }, { email: match }]
      : [{ actor: { name: match } }, { action: match }, { entityType: match }];
  }
  const dir = q.sortOrder || (users ? 'asc' : 'desc');
  const [data, total] = await db.$transaction(
    [
      model.findMany({
        where,
        select: users ? userFields : auditFields,
        orderBy: [{ [users ? 'name' : 'createdAt']: dir }, { id: dir }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      model.count({ where }),
    ],
    { isolationLevel: 'RepeatableRead' },
  );
  return { data, meta: pageMeta(q, total) };
}
export async function adminDetail(kind, id) {
  const row =
    kind === 'users'
      ? await db.user.findUnique({ where: { id }, select: userFields })
      : await db.auditLog.findUnique({
          where: { id },
          select: { ...auditFields, metadata: true },
        });
  if (!row) throw fault(404, 'NOT_FOUND');
  if (kind === 'audit-logs') row.metadata = safeMetadata(row.metadata);
  return row;
}
export function updateAccount(actorId, familyId, id, patch) {
  return db.$transaction(
    async (tx) => {
      // A single transaction-scoped lock orders every membership/status change.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(7401, 7)`;
      const actor = await tx.user.findFirst({
        where: {
          id: actorId,
          role: 'ADMIN',
          active: true,
          tokens: {
            some: { familyId, revokedAt: null, expiresAt: { gt: new Date() } },
          },
        },
        select: { id: true },
      });
      if (!actor) throw fault(403, 'FORBIDDEN');
      await tx.$queryRaw`SELECT id FROM "User" WHERE id=${id}::uuid FOR UPDATE`;
      const user = await tx.user.findUnique({
        where: { id },
        select: userFields,
      });
      if (!user) throw fault(404, 'NOT_FOUND');
      const field = Object.keys(patch)[0];
      if (user[field] === patch[field]) return user;
      if (
        user.active &&
        user.role === 'ADMIN' &&
        (patch.active === false || (patch.role && patch.role !== 'ADMIN')) &&
        (await tx.user.count({ where: { active: true, role: 'ADMIN' } })) === 1
      )
        throw fault(409, 'LAST_ADMIN');
      if (id === actorId) throw fault(409, 'SELF_CHANGE');
      const updated = await tx.user.update({
        where: { id },
        data: patch,
        select: userFields,
      });
      await tx.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          actorId,
          entityId: id,
          entityType: 'User',
          action:
            field === 'role' ? 'USER_ROLE_CHANGED' : 'USER_STATUS_CHANGED',
          metadata:
            field === 'role'
              ? { previousRole: user.role, role: updated.role }
              : { previousActive: user.active, active: updated.active },
        },
      });
      return updated;
    },
    { isolationLevel: 'ReadCommitted' },
  );
}
