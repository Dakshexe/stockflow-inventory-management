import { z } from 'zod';
import { fault } from '../utils/security.js';
export function parse(schema, input) {
  const result = schema.safeParse(input);
  if (!result.success) throw fault(400, 'INVALID_INPUT');
  return result.data;
}
export const uuid = z.uuid();
export const role = z.enum(['ADMIN', 'MANAGER', 'VIEWER']);
export const reportKind = z.enum([
  'valuation',
  'low-stock',
  'out-of-stock',
  'movements',
]);
const term = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .refine((s) => !s.includes('\0'))
  .optional();
const number = (max) => z.coerce.number().int().min(1).max(max);
const paging = {
  page: number(1000000).default(1),
  pageSize: number(100).default(25),
  q: term,
  sortOrder: z.enum(['asc', 'desc']).optional(),
};
const days = { from: z.iso.date().optional(), to: z.iso.date().optional() };
const ordered = (v) => !v.from || !v.to || v.from <= v.to;
export const dashboardQuery = z
  .strictObject({ ...days, range: z.enum(['7', '30', '90']).optional() })
  .refine(
    (v) =>
      ordered(v) &&
      ((!v.from && !v.to) ||
        (v.from &&
          v.to &&
          !v.range &&
          Date.parse(v.to) - Date.parse(v.from) < 366 * 86400000)),
  );
export const reportQuery = (kind) =>
  z
    .strictObject({
      ...paging,
      ...(kind === 'movements'
        ? {
            ...days,
            type: z.enum(['IN', 'OUT', 'ADJUSTMENT']).optional(),
            productId: uuid.optional(),
            sortBy: z.enum(['createdAt', 'delta']).optional(),
          }
        : {
            categoryId: uuid.optional(),
            supplierId: uuid.optional(),
            sortBy: z.enum(['name', 'sku', 'quantity', 'value']).optional(),
          }),
    })
    .refine(ordered);
export const auditQuery = z
  .strictObject({
    ...paging,
    ...days,
    actorId: uuid.optional(),
    entityId: uuid.optional(),
    action: term,
    entityType: term,
  })
  .refine(ordered);
export const userQuery = z.strictObject({
  ...paging,
  role: role.optional(),
  active: z.enum(['true', 'false']).optional(),
});
export const bounds = ({ from, to }) => ({
  gte: from ? new Date(from) : undefined,
  lt: to ? new Date(Date.parse(to) + 86400000) : undefined,
});
export function dashboardBounds(q) {
  const end = q.to || new Date().toISOString().slice(0, 10);
  const start =
    q.from ||
    new Date(Date.parse(end) - (Number(q.range || 30) - 1) * 86400000)
      .toISOString()
      .slice(0, 10);
  return { from: start, to: end, ...bounds({ from: start, to: end }) };
}
export const pageMeta = (q, total) => ({
  page: q.page,
  pageSize: q.pageSize,
  total,
  totalPages: Math.ceil(total / q.pageSize),
});
