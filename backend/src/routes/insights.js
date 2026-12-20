import { Router } from 'express';
import { z } from 'zod';
import { authenticate, authorize, validate } from '../middleware/auth.js';
import {
  dashboardQuery,
  reportKind,
  reportQuery,
  auditQuery,
  userQuery,
  uuid,
  role,
  parse,
} from '../validators/insights.js';
import { dashboard, report } from '../repositories/analytics.js';
import {
  directory,
  adminDetail,
  updateAccount,
} from '../repositories/administration.js';
const productCols = {
  name: 'Product',
  sku: 'SKU',
  category: 'Category',
  supplier: 'Supplier',
  quantity: 'Quantity',
  reorderLevel: 'Reorder level',
};
const moneyCols = { unitCost: 'Unit cost', value: 'Inventory value' };
const movementCols = {
  product: 'Product',
  sku: 'SKU',
  type: 'Movement type',
  delta: 'Quantity change',
  previousQuantity: 'Previous quantity',
  updatedQuantity: 'Resulting quantity',
  reason: 'Reason',
  actor: 'Actor',
  createdAt: 'Timestamp (UTC)',
};
export function csv(kind, rows) {
  const columns =
    kind === 'movements'
      ? movementCols
      : kind === 'valuation'
        ? { ...productCols, ...moneyCols }
        : productCols;
  const quote = (v) => '"' + String(v).replaceAll('"', '""') + '"';
  function cell(key, v) {
    if (v instanceof Date) return v.toISOString();
    if (typeof v === 'number' || Object.hasOwn(moneyCols, key))
      return String(v);
    const s = String(v ?? '');
    return quote(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(s) ? "'" + s : s);
  }
  return (
    '\uFEFF' +
    [
      Object.values(columns).map(quote).join(','),
      ...rows.map((r) =>
        Object.keys(columns)
          .map((k) => cell(k, r[k]))
          .join(','),
      ),
    ].join('\r\n') +
    '\r\n'
  );
}
export const insights = Router();
insights.get('/dashboard/stats', authenticate, async (req, res) =>
  res.json({ data: await dashboard(parse(dashboardQuery, req.query)) }),
);
insights.get('/reports/:kind', authenticate, async (req, res) => {
  const exporting = req.params.kind === 'export';
  const { kind: requested, ...filters } = req.query;
  const kind = parse(reportKind, exporting ? requested : req.params.kind);
  const q = parse(reportQuery(kind), exporting ? filters : req.query);
  const result = await report(kind, q, exporting);
  if (!exporting) return res.json(result);
  res
    .attachment('stockflow-' + kind + '.csv')
    .type('text/csv; charset=utf-8')
    .send(csv(kind, result.data));
});
for (const [kind, schema, permission] of [
  ['users', userQuery, 'users'],
  ['audit-logs', auditQuery, 'audit'],
]) {
  insights.get(
    '/' + kind,
    authenticate,
    authorize(permission),
    async (req, res) =>
      res.json(await directory(kind, parse(schema, req.query))),
  );
  insights.get(
    '/' + kind + '/:id',
    authenticate,
    authorize(permission),
    async (req, res) =>
      res.json({ data: await adminDetail(kind, parse(uuid, req.params.id)) }),
  );
}
for (const [path, shape] of [
  ['role', { role }],
  ['status', { active: z.boolean() }],
]) {
  insights.patch(
    '/users/:id/' + path,
    authenticate,
    authorize('users'),
    validate(z.strictObject(shape)),
    async (req, res) =>
      res.json({
        data: await updateAccount(
          req.user.id,
          req.familyId,
          parse(uuid, req.params.id),
          req.body,
        ),
      }),
  );
}
