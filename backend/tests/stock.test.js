import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import request from 'supertest';
import { beforeAll, afterAll, afterEach, it, expect } from 'vitest';
import { db } from '../src/config/database.js';
import {
  databaseUrl,
  requireLocalDatabase,
} from '../src/config/environment.js';
import { auth } from '../src/config/auth.js';
import { verifyAccess } from '../src/utils/security.js';
import { createApp } from '../src/app.js';
if (process.env.NODE_ENV !== 'test') throw Error('Requires test mode');
requireLocalDatabase(databaseUrl(), 'test');
const pool = new pg.Pool({ connectionString: databaseUrl(), max: 2 }),
  app = createApp(500),
  tokens = {},
  families = [],
  ids = [];
const origin = auth.origin;
let template;
const ledger = readFileSync(
  new URL('../prisma/verify-ledger.sql', import.meta.url),
  'utf8',
);
beforeAll(async () => {
  expect((await pool.query('SELECT current_database() AS db')).rows[0].db).toBe(
    'stockflow_test',
  );
  template = await db.product.findFirstOrThrow({
    select: { categoryId: true, supplierId: true },
  });
  for (const role of ['manager', 'admin', 'viewer']) {
    const r = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .set('X-StockFlow-Request', '1')
      .send({
        email: role + '@stockflow.example',
        password: process.env.DEMO_PASSWORD,
      });
    expect(r.status).toBe(200);
    tokens[role] = r.body.data.accessToken;
    families.push(verifyAccess(tokens[role]).sid);
  }
});
afterEach(async () => expect((await pool.query(ledger)).rows).toEqual([]));
afterAll(async () => {
  const movements = await db.stockMovement.findMany({
    where: { productId: { in: ids } },
    select: { id: true },
  });
  await db.$transaction([
    db.auditLog.deleteMany({
      where: { entityId: { in: [...ids, ...movements.map((m) => m.id)] } },
    }),
    db.stockMovement.deleteMany({ where: { productId: { in: ids } } }),
    db.product.deleteMany({ where: { id: { in: ids } } }),
    db.refreshToken.deleteMany({ where: { familyId: { in: families } } }),
  ]);
  await Promise.all([pool.end(), db.$disconnect()]);
});
async function product() {
  const p = await db.product.create({
    data: {
      ...template,
      name: 'Movement fixture',
      sku: 'M-' + randomUUID().toUpperCase(),
      description: 'Test',
      costPrice: '1',
      sellingPrice: '2',
    },
  });
  ids.push(p.id);
  return p.id;
}
function post(path, input, role = 'manager', key) {
  const r = request(app)
    .post('/api/v1/stock/' + path)
    .set('Authorization', 'Bearer ' + tokens[role]);
  if (key) r.set('Idempotency-Key', key);
  return r.send(input);
}
const body = (productId, quantity) => ({
  productId,
  quantity,
  reason: 'Warehouse transfer',
});
const count = (productId, expectedQuantity, targetQuantity) => ({
  productId,
  expectedQuantity,
  targetQuantity,
  reason: 'Physical recount',
});
const get = (path) =>
  request(app)
    .get('/api/v1/stock/movements' + path)
    .set('Authorization', 'Bearer ' + tokens.viewer);
async function balance(id) {
  return (await db.product.findUniqueOrThrow({ where: { id } })).quantity;
}
/** Hold the actual product lock. Release only after PostgreSQL reports all HTTP writers blocked, directly or transitively. */
async function overlap(id, calls) {
  const gate = await pool.connect();
  let pending;
  try {
    await gate.query('BEGIN');
    const { rows } = await gate.query(
      'SELECT pg_backend_pid() AS pid FROM "Product" WHERE id=$1 FOR UPDATE',
      [id],
    );
    pending = Promise.all(calls.map((call) => call.then((r) => r)));
    const deadline = Date.now() + 3000;
    let waiting = 0;
    while (waiting < calls.length && Date.now() < deadline) {
      const observation = await pool.query(
        'WITH RECURSIVE waiting(pid) AS (SELECT $1::int UNION SELECT a.pid FROM pg_stat_activity a JOIN waiting w ON w.pid = ANY(pg_blocking_pids(a.pid)) WHERE a.datname=current_database()) SELECT count(*)::int-1 AS n FROM waiting',
        [rows[0].pid],
      );
      waiting = observation.rows[0].n;
      if (waiting < calls.length) await delay(10);
    }
    expect(waiting).toBeGreaterThanOrEqual(calls.length);
  } finally {
    await gate.query('ROLLBACK');
    gate.release();
    if (pending) await pending;
  }
  return pending;
}
it('records receipts, issues and counts including zero; checks audit, safe detail and history filters', async () => {
  const id = await product();
  const events = [];
  for (const [path, input, prev, next] of [
    ['in', body(id, 6), 0, 6],
    ['out', body(id, 1), 6, 5],
    ['adjust', count(id, 5, 8), 5, 8],
    ['adjust', count(id, 8, 3), 8, 3],
    ['adjust', count(id, 3, 0), 3, 0],
  ]) {
    const r = await post(path, input, 'admin');
    expect(r.status).toBe(201);
    const m = r.body.data.movement;
    expect(r.body.data.quantity).toBe(next);
    expect(m).toMatchObject({
      productId: id,
      type: path === 'adjust' ? 'ADJUSTMENT' : path.toUpperCase(),
      actorId: verifyAccess(tokens.admin).sub,
      previousQuantity: prev,
      updatedQuantity: next,
      delta: next - prev,
    });
    events.push(m);
    expect(
      await db.auditLog.findFirst({ where: { entityId: m.id } }),
    ).toMatchObject({
      actorId: m.actorId,
      action: 'STOCK_' + m.type,
      metadata: {
        productId: id,
        type: m.type,
        previousQuantity: prev,
        updatedQuantity: next,
        delta: next - prev,
      },
    });
  }
  expect((await post('adjust', count(id, 0, 0))).status).toBe(409);
  expect((await post('adjust', count(id, 2, 7))).status).toBe(409);
  const filtered = await get('').query({
    productId: id,
    actorId: events[0].actorId,
    type: 'ADJUSTMENT',
    from: events[2].createdAt,
    to: events[4].createdAt,
    sortOrder: 'asc',
    q: 'recount',
    pageSize: 1,
    page: 2,
  });
  expect(filtered.body.meta).toEqual({
    page: 2,
    pageSize: 1,
    total: 2,
    totalPages: 2,
  });
  expect(filtered.body.data[0].id).toBe(events[3].id);
  expect(
    (await get('').query({ productId: id, sortBy: 'delta', sortOrder: 'desc' }))
      .body.data[0].delta,
  ).toBe(6);
  await request(app)
    .delete('/api/v1/products/' + id)
    .set('Authorization', 'Bearer ' + tokens.admin)
    .expect(204);
  const detail = await get('/' + events[0].id);
  expect(detail.status).toBe(200);
  expect(Object.keys(detail.body.data.actor).sort()).toEqual(['id', 'name']);
  expect((await post('in', body(id, 1))).body.error.code).toBe(
    'PRODUCT_ARCHIVED',
  );
});
it.each([
  { productId: 'invalid' },
  { quantity: 0 },
  { quantity: -1 },
  { quantity: 0.5 },
  { quantity: 2147483648 },
  { reason: '  ' },
  { reason: undefined },
  { productId: undefined },
  { reason: 'a' },
  { actorId: randomUUID() },
  { previousQuantity: 0 },
  { updatedQuantity: 1 },
])('rejects invalid write %#', async (bad) =>
  expect((await post('in', { ...body(randomUUID(), 1), ...bad })).status).toBe(
    400,
  ),
);
it('checks authentication, permissions, missing rows, counted bounds, date windows and pagination', async () => {
  expect((await request(app).get('/api/v1/stock/movements')).status).toBe(401);
  for (const path of ['in', 'out', 'adjust'])
    expect((await post(path, {}, 'viewer')).status).toBe(403);
  expect((await post('in', body(randomUUID(), 1))).status).toBe(404);
  expect((await get('/' + randomUUID())).status).toBe(404);
  for (const q of [
    { pageSize: 101 },
    { from: '2026-01-01' },
    { from: '2026-01-02T00:00:00Z', to: '2026-01-01T00:00:00Z' },
    { type: 'foo' },
  ])
    expect((await get('').query(q)).status).toBe(400);
  expect((await post('adjust', count(randomUUID(), 0, -1))).status).toBe(400);
});
it('rejects an overflowing balance without a success audit or movement', async () => {
  const id = await product();
  expect((await post('in', body(id, 2147483647))).status).toBe(201);
  expect((await post('in', body(id, 1))).body.error.code).toBe(
    'BALANCE_OVERFLOW',
  );
  expect(await db.stockMovement.count({ where: { productId: id } })).toBe(1);
  expect(await balance(id)).toBe(2147483647);
});
it('allows only one of two blocked issues of the last unit', async () => {
  const id = await product();
  await post('in', body(id, 1));
  const rs = await overlap(id, [
    post('out', body(id, 1)),
    post('out', body(id, 1)),
  ]);
  expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
  expect(rs.find((r) => r.status === 409).body.error.code).toBe(
    'INSUFFICIENT_STOCK',
  );
  expect(await balance(id)).toBe(0);
  expect(await db.stockMovement.count({ where: { productId: id } })).toBe(2);
});
it('serializes multiple receipts and a mixed receipt/issue without lost updates', async () => {
  const id = await product();
  let rs = await overlap(
    id,
    [1, 2, 3].map((n) => post('in', body(id, n))),
  );
  expect(rs.map((r) => r.status)).toEqual([201, 201, 201]);
  expect(await balance(id)).toBe(6);
  rs = await overlap(id, [post('out', body(id, 4)), post('in', body(id, 2))]);
  expect(rs.map((r) => r.status)).toEqual([201, 201]);
  expect(await balance(id)).toBe(4);
});
it('checks a physical count only after the lock is granted', async () => {
  const id = await product();
  const [adjust, receipt] = await overlap(id, [
    post('adjust', count(id, 0, 3)),
    post('in', body(id, 2)),
  ]);
  expect(receipt.status).toBe(201);
  expect([201, 409]).toContain(adjust.status);
  expect(await balance(id)).toBe(adjust.status === 201 ? 5 : 2);
  if (adjust.status === 409) expect(adjust.body.error.code).toBe('STALE_COUNT');
});
it('serializes receipt against archive', async () => {
  const id = await product();
  const [receipt, archive] = await overlap(id, [
    post('in', body(id, 1)),
    request(app)
      .delete('/api/v1/products/' + id)
      .set('Authorization', 'Bearer ' + tokens.manager),
  ]);
  expect([
    [201, 409],
    [409, 204],
  ]).toContainEqual([receipt.status, archive.status]);
  const p = await db.product.findUniqueOrThrow({ where: { id } });
  expect(p.quantity).toBe(p.archivedAt ? 0 : 1);
});
it('deduplicates blocked identical requests, rejects key conflicts and preserves the original result', async () => {
  const id = await product(),
    key = randomUUID();
  const rs = await overlap(
    id,
    [1, 2].map(() => post('in', body(id, 2), 'manager', key)),
  );
  expect(rs.map((r) => r.status).sort()).toEqual([200, 201]);
  expect(rs[0].body).toEqual(rs[1].body);
  expect((await post('in', body(id, 3), 'manager', key)).status).toBe(409);
  expect((await post('out', body(id, 2), 'manager', key)).status).toBe(409);
  expect((await post('in', body(id, 2), 'admin', key)).status).toBe(201);
  expect((await post('in', body(id, 2), 'manager', key)).body).toEqual(
    rs[0].body,
  );
  expect(await balance(id)).toBe(4);
});
it.each(['StockMovement', 'AuditLog'])(
  'rolls back balance, movement and success audit on a real %s insertion failure',
  async (table) => {
    const id = await product();
    // Both identifiers are fixed test cases. Product UUID comes from this suite's database fixture.
    const condition =
      table === 'StockMovement'
        ? '"productId"'
        : "(metadata->>'productId')::uuid";
    const constraint = 'stock_test_' + id.replaceAll('-', '');
    await pool.query(
      `ALTER TABLE "${table}" ADD CONSTRAINT ${constraint} CHECK (${condition} IS DISTINCT FROM '${id}'::uuid) NOT VALID`,
    );
    try {
      const r = await post('in', body(id, 1));
      expect(r.status).toBe(500);
      expect(r.body).toEqual({ error: { code: 'INTERNAL_ERROR' } });
      expect(await balance(id)).toBe(0);
      expect(await db.stockMovement.count({ where: { productId: id } })).toBe(
        0,
      );
      expect(
        await db.auditLog.count({
          where: { metadata: { path: ['productId'], equals: id } },
        }),
      ).toBe(0);
    } finally {
      await pool.query(`ALTER TABLE "${table}" DROP CONSTRAINT ${constraint}`);
    }
  },
);
