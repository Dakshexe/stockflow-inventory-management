import { Prisma } from '../../generated/prisma/client.ts';
import { db } from '../config/database.js';
import { fault } from '../utils/security.js';
import { dashboardBounds, bounds, pageMeta } from '../validators/insights.js';
const { sql, empty } = Prisma;
const snapshot = (fn) =>
  db.$transaction(fn, { isolationLevel: 'RepeatableRead' });
const movementSource = sql`FROM "StockMovement" m JOIN "Product" p ON p.id=m."productId" JOIN "User" u ON u.id=m."actorId"`;
const movementColumns = sql`m.id,p.name AS product,p.sku,m.type,m.delta,m."previousQuantity",m."updatedQuantity",m.reason,u.name AS actor,m."createdAt"`;
export function dashboard(q) {
  return snapshot((tx) => dashboardSnapshot(tx, q));
}
export async function dashboardSnapshot(tx, q) {
  const { from, to, gte, lt } = dashboardBounds(q);
  const [current] =
    await tx.$queryRaw`SELECT COUNT(*)::int AS products, COALESCE(SUM(quantity),0)::float8 AS units,
 COALESCE(SUM(quantity*"costPrice"),0.00)::text AS valuation,
 COUNT(*) FILTER(WHERE quantity>"reorderLevel")::int AS healthy,
 COUNT(*) FILTER(WHERE quantity>0 AND quantity<="reorderLevel")::int AS low,
 COUNT(*) FILTER(WHERE quantity=0)::int AS unavailable,
 (SELECT COUNT(*)::int FROM "Category" WHERE "archivedAt" IS NULL) AS categories,
 (SELECT COUNT(*)::int FROM "Supplier" WHERE "archivedAt" IS NULL) AS suppliers
 FROM "Product" WHERE "archivedAt" IS NULL`;
  const distribution =
    await tx.$queryRaw`SELECT c.name,COUNT(p.id)::int AS products FROM "Category" c LEFT JOIN "Product" p ON p."categoryId"=c.id AND p."archivedAt" IS NULL WHERE c."archivedAt" IS NULL GROUP BY c.id,c.name ORDER BY products DESC,c.name,c.id`;
  const trend =
    await tx.$queryRaw`WITH totals AS (SELECT ("createdAt" AT TIME ZONE 'UTC')::date AS day,
 SUM(delta) FILTER(WHERE type='IN') AS receipts, -SUM(delta) FILTER(WHERE type='OUT') AS issues,
 SUM(delta) FILTER(WHERE type='ADJUSTMENT' AND delta>0) AS gains,
 -SUM(delta) FILTER(WHERE type='ADJUSTMENT' AND delta<0) AS losses FROM "StockMovement"
 WHERE "createdAt">=${gte} AND "createdAt"<${lt} GROUP BY 1)
 SELECT (${from}::date+i)::text AS day,COALESCE(receipts,0)::float8 AS receipts,COALESCE(issues,0)::float8 AS issues,COALESCE(gains,0)::float8 AS gains,COALESCE(losses,0)::float8 AS losses
 FROM generate_series(0,${to}::date-${from}::date) i LEFT JOIN totals ON totals.day=${from}::date+i ORDER BY i`;
  const recent =
    await tx.$queryRaw`SELECT ${movementColumns} ${movementSource} WHERE m."createdAt">=${gte} AND m."createdAt"<${lt} ORDER BY m."createdAt" DESC,m.id DESC LIMIT 8`;
  return { current, distribution, trend, recent, from, to };
}
export const exportLimit = 5000;
function reportSource(kind, q) {
  const conditions = [];
  let columns, source, sort;
  const movement = kind === 'movements';
  if (movement) {
    columns = movementColumns;
    source = movementSource;
    sort = q.sortBy === 'delta' ? sql`m.delta` : sql`m."createdAt"`;
    const { gte, lt } = bounds(q);
    if (gte) conditions.push(sql`m."createdAt">=${gte}`);
    if (lt) conditions.push(sql`m."createdAt"<${lt}`);
    if (q.type) conditions.push(sql`m.type=${q.type}::"MovementType"`);
    if (q.productId) conditions.push(sql`p.id=${q.productId}::uuid`);
  } else {
    columns = sql`p.id,p.name,p.sku,c.name AS category,s.name AS supplier,p.quantity,p."reorderLevel",p."costPrice"::text AS "unitCost",(p.quantity*p."costPrice")::text AS value`;
    source = sql`FROM "Product" p JOIN "Category" c ON c.id=p."categoryId" JOIN "Supplier" s ON s.id=p."supplierId"`;
    sort = {
      name: sql`p.name`,
      sku: sql`p.sku`,
      quantity: sql`p.quantity`,
      value: sql`(p."costPrice"*p.quantity)`,
    }[q.sortBy || 'name'];
    conditions.push(sql`p."archivedAt" IS NULL`);
    if (kind === 'low-stock')
      conditions.push(sql`p.quantity>0 AND p.quantity<=p."reorderLevel"`);
    if (kind === 'out-of-stock') conditions.push(sql`p.quantity=0`);
    if (q.categoryId)
      conditions.push(sql`p."categoryId"=${q.categoryId}::uuid`);
    if (q.supplierId)
      conditions.push(sql`p."supplierId"=${q.supplierId}::uuid`);
  }
  if (q.q) {
    const term = '%' + q.q.replace(/[\\%_]/g, '\\$&') + '%';
    conditions.push(
      sql`(p.name ILIKE ${term} OR p.sku ILIKE ${term} ${movement ? sql`OR m.reason ILIKE ${term}` : empty})`,
    );
  }
  const where = conditions.length
    ? sql`WHERE ${Prisma.join(conditions, ' AND ')}`
    : empty;
  const dir =
    (q.sortOrder || (movement ? 'desc' : 'asc')) === 'desc'
      ? sql`DESC`
      : sql`ASC`;
  return {
    columns,
    filtered: sql`${source} ${where}`,
    order: sql`ORDER BY ${sort} ${dir},${movement ? sql`m.id` : sql`p.id`} ${dir}`,
  };
}
export function report(kind, q, exporting = false) {
  const { columns, filtered, order } = reportSource(kind, q);
  return snapshot(async (tx) => {
    const [summary] =
      await tx.$queryRaw`SELECT COUNT(*)::int AS total ${kind === 'valuation' ? sql`,COALESCE(SUM(p."costPrice"*p.quantity),0.00)::text AS valuation` : empty} ${filtered}`;
    if (exporting && summary.total > exportLimit)
      throw fault(400, 'EXPORT_LIMIT');
    const data =
      await tx.$queryRaw`SELECT ${columns} ${filtered} ${order} LIMIT ${exporting ? exportLimit : q.pageSize} OFFSET ${exporting ? 0 : (q.page - 1) * q.pageSize}`;
    return { data, meta: pageMeta(q, summary.total), summary };
  });
}
