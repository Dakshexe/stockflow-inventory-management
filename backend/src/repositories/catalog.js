import { Prisma } from '../../generated/prisma/client.ts';
import { db } from '../config/database.js';
const common = {
  id: true,
  name: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
};
const label = { select: { id: true, name: true } };
const count = { select: { products: true } };
export const selects = {
  product: {
    ...common,
    description: true,
    sku: true,
    categoryId: true,
    supplierId: true,
    category: label,
    supplier: label,
    costPrice: true,
    sellingPrice: true,
    quantity: true,
    reorderLevel: true,
  },
  category: { ...common, description: true, _count: count },
  supplier: {
    ...common,
    email: true,
    phone: true,
    address: true,
    contactPerson: true,
    _count: count,
  },
};
const tables = {
  product: Prisma.sql`"Product"`,
  category: Prisma.sql`"Category"`,
  supplier: Prisma.sql`"Supplier"`,
};
export const entityNames = {
  product: 'Product',
  category: 'Category',
  supplier: 'Supplier',
};
/** Table and lock mode come from server constants. Bind the UUID as a value. */
export async function lockRow(tx, kind, id, shared = false) {
  const lock = shared ? Prisma.sql`FOR SHARE` : Prisma.sql`FOR UPDATE`;
  const quantity = kind === 'product' ? Prisma.sql`, quantity` : Prisma.empty;
  const [row] =
    await tx.$queryRaw`SELECT id, "archivedAt" ${quantity} FROM ${tables[kind]} WHERE id=${id}::uuid ${lock}`;
  return row;
}
export function find(kind, id) {
  return db[kind].findUnique({ where: { id }, select: selects[kind] });
}
export function list(kind, query) {
  const {
    q,
    status,
    categoryId,
    supplierId,
    stockStatus,
    sortBy,
    sortOrder,
    page,
    pageSize,
  } = query;
  const where = {};
  if (status !== 'all')
    where.archivedAt = status === 'active' ? null : { not: null };
  if (categoryId) where.categoryId = categoryId;
  if (supplierId) where.supplierId = supplierId;
  if (q) {
    const contains = q.replace(/[\\%_]/g, '\\$&');
    const fields =
      kind === 'product'
        ? ['name', 'sku']
        : kind === 'supplier'
          ? ['name', 'email', 'contactPerson']
          : ['name'];
    where.OR = fields.map((field) => ({
      [field]: { contains, mode: 'insensitive' },
    }));
  }
  if (stockStatus === 'low')
    where.quantity = { gt: 0, lte: db.product.fields.reorderLevel };
  if (stockStatus === 'out') where.quantity = 0;
  if (stockStatus === 'in-stock')
    where.quantity = { gt: db.product.fields.reorderLevel };
  return db.$transaction(
    [
      db[kind].findMany({
        where,
        select: selects[kind],
        orderBy: [{ [sortBy]: sortOrder }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db[kind].count({ where }),
    ],
    { isolationLevel: 'RepeatableRead' },
  );
}
export function save(tx, kind, id, data) {
  const args = { data, select: selects[kind] };
  return id
    ? tx[kind].update({ ...args, where: { id } })
    : tx[kind].create(args);
}
export function activeReferences(tx, kind, id) {
  return tx.product.count({ where: { [kind + 'Id']: id, archivedAt: null } });
}
export function auditMutation(tx, kind, id, actorId, action, fields) {
  return tx.auditLog.create({
    data: {
      entityType: entityNames[kind],
      entityId: id,
      actorId,
      action,
      metadata: { fields },
    },
  });
}
