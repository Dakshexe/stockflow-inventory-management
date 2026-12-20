import { db } from '../config/database.js';
const select = {
  id: true,
  productId: true,
  actorId: true,
  type: true,
  reason: true,
  delta: true,
  previousQuantity: true,
  updatedQuantity: true,
  createdAt: true,
};
const historySelect = {
  ...select,
  product: { select: { id: true, sku: true, name: true } },
  actor: { select: { id: true, name: true } },
};
export function detail(id) {
  return db.stockMovement.findUnique({ where: { id }, select: historySelect });
}
export function history(query) {
  const {
    productId,
    actorId,
    type,
    from,
    to,
    q,
    sortBy,
    sortOrder,
    page,
    pageSize,
  } = query;
  const where = { productId, actorId, type, createdAt: { gte: from, lt: to } };
  if (q) {
    const match = {
      contains: q.replace(/[\\%_]/g, '\\$&'),
      mode: 'insensitive',
    };
    where.OR = [
      { reason: match },
      { product: { sku: match } },
      { product: { name: match } },
    ];
  }
  return db.$transaction(
    [
      db.stockMovement.findMany({
        where,
        select: historySelect,
        orderBy: [{ [sortBy]: sortOrder }, { id: sortOrder }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.stockMovement.count({ where }),
    ],
    { isolationLevel: 'RepeatableRead' },
  );
}
export async function priorRequest(tx, id) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 5))`;
  return tx.stockMovement.findUnique({ where: { id }, select });
}
/** The caller holds the product lock. Keep millisecond timestamps strictly increasing per product. */
export async function append(tx, data) {
  const { productId, actorId, type, delta, previousQuantity, updatedQuantity } =
    data;
  const latest = await tx.stockMovement.findFirst({
    where: { productId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { createdAt: true },
  });
  const createdAt = new Date(
    Math.max(Date.now(), (latest?.createdAt.getTime() ?? 0) + 1),
  );
  await tx.product.update({
    where: { id: productId },
    data: { quantity: updatedQuantity },
  });
  const movement = await tx.stockMovement.create({
    data: { ...data, createdAt },
    select,
  });
  await tx.auditLog.create({
    data: {
      actorId,
      action: 'STOCK_' + type,
      entityType: 'StockMovement',
      entityId: movement.id,
      createdAt,
      metadata: { productId, type, delta, previousQuantity, updatedQuantity },
    },
  });
  return movement;
}
