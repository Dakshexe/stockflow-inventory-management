import { afterAll, beforeAll, it, expect } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import { db } from '../src/config/database.js';
import {
  databaseUrl,
  requireLocalDatabase,
} from '../src/config/environment.js';
import { createApp } from '../src/app.js';
import { auth } from '../src/config/auth.js';
import { csv } from '../src/routes/insights.js';
import { dashboardSnapshot } from '../src/repositories/analytics.js';
import { verifyAccess } from '../src/utils/security.js';
requireLocalDatabase(databaseUrl(), 'test');
const app = createApp(500),
  pool = new pg.Pool({ connectionString: databaseUrl() }),
  tokens = {},
  ids = [],
  families = [];
const fetchGet = (path, who = 'viewer') =>
  request(app)
    .get('/api/v1/' + path)
    .set('Authorization', 'Bearer ' + tokens[who]);
const patch = (id, body, who = 'admin', path = 'role') =>
  request(app)
    .patch('/api/v1/users/' + id + '/' + path)
    .set('Authorization', 'Bearer ' + tokens[who])
    .send(body);
const login = async (email) => {
  const r = await request(app)
    .post('/api/v1/auth/login')
    .set('Origin', auth.origin)
    .set('X-StockFlow-Request', '1')
    .send({ email, password: process.env.DEMO_PASSWORD });
  expect(r.status).toBe(200);
  families.push(verifyAccess(r.body.data.accessToken).sid);
  return r.body.data.accessToken;
};
let admin, disposable, base, archived;
const tag = randomUUID();
beforeAll(async () => {
  expect((await pool.query('select current_database() db')).rows[0].db).toBe(
    'stockflow_test',
  );
  for (const role of ['admin', 'manager', 'viewer'])
    tokens[role] = await login(role + '@stockflow.example');
  admin = await db.user.findUniqueOrThrow({
    where: { email: 'admin@stockflow.example' },
  });
  disposable = await db.user.create({
    data: {
      name: 'Test account',
      email: tag + '@example.test',
      passwordHash: admin.passwordHash,
    },
  });
  tokens.fixture = await login(disposable.email);
  base = await db.product.findFirstOrThrow({
    select: { categoryId: true, supplierId: true },
  });
  archived = await db.product.create({
    data: {
      ...base,
      name: 'Retired ' + tag,
      sku: tag.toUpperCase(),
      description: 'test',
      costPrice: '0.11',
      sellingPrice: '1.00',
      archivedAt: new Date(),
    },
  });
  ids.push(archived.id);
  for (const [i, [type, delta, previousQuantity, updatedQuantity]] of [
    ['IN', 5, 0, 5],
    ['ADJUSTMENT', 2, 5, 7],
    ['ADJUSTMENT', -3, 7, 4],
    ['OUT', -4, 4, 0],
  ].entries()) {
    await db.stockMovement.create({
      data: {
        productId: archived.id,
        actorId: admin.id,
        type,
        delta,
        previousQuantity,
        updatedQuantity,
        reason: 'Historical ' + tag,
        createdAt: new Date('2002-01-02T00:00:0' + i + 'Z'),
      },
    });
  }
});
afterAll(async () => {
  if (disposable)
    await db.$transaction([
      db.auditLog.deleteMany({
        where: {
          OR: [{ entityId: disposable.id }, { actorId: disposable.id }],
        },
      }),
      db.refreshToken.deleteMany({ where: { userId: disposable.id } }),
      db.user.delete({ where: { id: disposable.id } }),
    ]);
  await db.stockMovement.deleteMany({ where: { productId: { in: ids } } });
  await db.product.deleteMany({ where: { id: { in: ids } } });
  await db.refreshToken.deleteMany({ where: { familyId: { in: families } } });
  await pool.end();
  await db.$disconnect();
});
it('returns zero metrics and calendar rows for an empty catalog', async () => {
  await db.$transaction(async (tx) => {
    for (const table of [
      'Product',
      'Supplier',
      'Category',
      'StockMovement',
      'User',
    ]) {
      await tx.$executeRawUnsafe(
        'CREATE TEMP TABLE "' +
          table +
          '" (LIKE public."' +
          table +
          '") ON COMMIT DROP',
      );
    }
    const data = await dashboardSnapshot(tx, { range: '7' });
    expect(data.current).toEqual({
      products: 0,
      suppliers: 0,
      categories: 0,
      units: 0,
      healthy: 0,
      low: 0,
      unavailable: 0,
      valuation: '0.00',
    });
    expect(data.trend).toHaveLength(7);
    expect(data.distribution).toEqual([]);
    expect(data.recent).toEqual([]);
  });
});
it('reconciles current valuation, units, stock thresholds and category counts', async () => {
  const p = await db.product.findMany({ where: { archivedAt: null } }),
    r = await fetchGet('dashboard/stats?range=7');
  expect(r.status).toBe(200);
  const { current: c, distribution } = r.body.data;
  const paise = p.reduce(
    (v, x) =>
      v + BigInt(x.costPrice.toFixed(2).replace('.', '')) * BigInt(x.quantity),
    0n,
  );
  expect(BigInt(c.valuation.replace('.', ''))).toBe(paise);
  expect(c.products).toBe(p.length);
  expect(c.units).toBe(p.reduce((v, x) => v + x.quantity, 0));
  expect(c.low).toBe(
    p.filter((x) => x.quantity > 0 && x.quantity <= x.reorderLevel).length,
  );
  expect(c.unavailable).toBe(p.filter((x) => !x.quantity).length);
  expect(c.healthy + c.low + c.unavailable).toBe(c.products);
  expect(distribution.reduce((v, x) => v + x.products, 0)).toBe(p.length);
});
it('aggregates archived history into four UTC series and zero-fills adjacent days', async () => {
  const { data } = (
    await fetchGet('dashboard/stats?from=2002-01-01&to=2002-01-03')
  ).body;
  expect(data.trend).toHaveLength(3);
  expect(data.trend[1]).toEqual({
    day: '2002-01-02',
    receipts: 5,
    issues: 4,
    gains: 2,
    losses: 3,
  });
  expect(data.trend[0].receipts + data.trend[2].issues).toBe(0);
  expect(data.recent).toHaveLength(4);
});
it.each([
  'range=8',
  'from=2000-01-01',
  'from=2002-01-01&to=2001-01-01',
  'from=2000-01-01&to=2003-01-01',
])('rejects an invalid analytics range %s', async (query) =>
  expect((await fetchGet('dashboard/stats?' + query)).status).toBe(400),
);
it('keeps filtered totals across pages and sorts exact valuation', async () => {
  const qs =
    'categoryId=' + base.categoryId + '&sortBy=value&sortOrder=desc&pageSize=1';
  const a = (await fetchGet('reports/valuation?' + qs)).body,
    b = (await fetchGet('reports/valuation?' + qs + '&page=2')).body;
  expect(a.summary).toEqual(b.summary);
  expect(a.data[0].id).not.toBe(b.data[0].id);
  const rows = await db.product.findMany({
    where: { categoryId: base.categoryId, archivedAt: null },
  });
  expect(a.summary.total).toBe(rows.length);
  expect(BigInt(a.summary.valuation.replace('.', ''))).toBe(
    rows.reduce(
      (n, p) =>
        n +
        BigInt(p.costPrice.toFixed(2).replace('.', '')) * BigInt(p.quantity),
      0n,
    ),
  );
});
it.each(['low-stock', 'out-of-stock'])(
  'filters %s by current stock',
  async (kind) => {
    const r = await fetchGet('reports/' + kind);
    expect(r.body.data.length).toBeGreaterThan(0);
    expect(
      r.body.data.every((p) =>
        kind === 'low-stock'
          ? p.quantity > 0 && p.quantity <= p.reorderLevel
          : p.quantity === 0,
      ),
    ).toBe(true);
  },
);
it('exports all filtered movement rows including negative numbers', async () => {
  const q = 'from=2002-01-02&to=2002-01-02&q=' + tag + '&pageSize=1';
  const r = await fetchGet('reports/export?kind=movements&' + q);
  expect(r.status).toBe(200);
  expect(r.headers['content-type']).toMatch(/text\/csv/);
  expect(r.text.trim().split('\r\n')).toHaveLength(5);
  expect(r.text).toContain(',-3,');
  expect((await fetchGet('reports/movements?' + q)).body.meta.total).toBe(4);
});
it('quotes CSV cells and neutralizes formula-like text only', () => {
  for (const v of ['=1', '+1', '-1', '@x', '\t1', '\r1', '\n1', '   =1'])
    expect(csv('movements', [{ reason: v }])).toContain('"\'' + v + '"');
  expect(csv('movements', [{ reason: 'a,"b"\nc', delta: -4 }])).toContain(
    '"a,""b""\nc"',
  );
});
it('rejects oversized exports before returning any rows', async () => {
  const prefix = 'BULK-' + tag.toUpperCase();
  try {
    await pool.query(
      'INSERT INTO "Product" (sku,name,description,"costPrice","sellingPrice","updatedAt","categoryId","supplierId") SELECT $1||n,$1,\'fixture\',1,1,now(),$2,$3 FROM generate_series(1,5001) n',
      [prefix, base.categoryId, base.supplierId],
    );
    expect(
      (await fetchGet('reports/export?kind=valuation&q=' + prefix)).body.error
        .code,
    ).toBe('EXPORT_LIMIT');
  } finally {
    await db.product.deleteMany({ where: { name: prefix } });
  }
});
it.each([
  'dashboard/stats',
  'reports/export?kind=valuation',
  'users',
  'audit-logs',
])('requires authentication for %s', async (path) =>
  expect((await request(app).get('/api/v1/' + path)).status).toBe(401),
);
it.each(['manager', 'viewer'])(
  'denies every administrative entry point to %s',
  async (who) => {
    for (const path of [
      'users',
      'users/' + admin.id,
      'audit-logs',
      'audit-logs/' + admin.id,
    ])
      expect((await fetchGet(path, who)).status).toBe(403);
    expect((await patch(disposable.id, { role: 'ADMIN' }, who)).status).toBe(
      403,
    );
    expect(
      (await patch(disposable.id, { active: false }, who, 'status')).status,
    ).toBe(403);
  },
);
it('pages and filters users and projects safe audit metadata', async () => {
  const u = (await fetchGet('users?active=true&role=VIEWER&q=' + tag, 'admin'))
    .body;
  expect(u.meta.total).toBe(1);
  expect(u.data[0]).not.toHaveProperty('passwordHash');
  const event = await db.auditLog.create({
    data: {
      actorId: admin.id,
      entityId: disposable.id,
      entityType: 'User',
      action: 'FIXTURE',
      metadata: { role: 'VIEWER', privateValue: 'excluded' },
    },
  });
  const a = await fetchGet(
    'audit-logs?action=FIXTURE&entityType=User&entityId=' +
      disposable.id +
      '&actorId=' +
      admin.id +
      '&pageSize=1&q=fixture',
    'admin',
  );
  expect(a.body.data[0].id).toBe(event.id);
  expect(
    (await fetchGet('audit-logs/' + event.id, 'admin')).body.data.metadata,
  ).toEqual({ role: 'VIEWER' });
});
it('rejects mass assignment, invalid roles and removal of the last administrator', async () => {
  for (const body of [{ role: 'ROOT' }, { role: 'ADMIN', active: false }])
    expect((await patch(disposable.id, body)).status).toBe(400);
  expect(
    (await patch(admin.id, { active: false }, 'admin', 'status')).body.error
      .code,
  ).toBe('LAST_ADMIN');
});
it('revokes sessions on role change and deactivation, records changes, permits reactivation', async () => {
  expect((await patch(disposable.id, { role: 'MANAGER' })).status).toBe(200);
  expect((await fetchGet('users', 'fixture')).status).toBe(401);
  tokens.fixture = await login(disposable.email);
  expect(
    (await patch(disposable.id, { active: false }, 'admin', 'status')).status,
  ).toBe(200);
  expect((await fetchGet('dashboard/stats', 'fixture')).status).toBe(401);
  expect(
    (await patch(disposable.id, { active: true }, 'admin', 'status')).status,
  ).toBe(200);
  expect((await fetchGet('dashboard/stats', 'fixture')).status).toBe(401);
  expect(
    await db.auditLog.count({
      where: { entityId: disposable.id, action: 'USER_STATUS_CHANGED' },
    }),
  ).toBe(2);
});
it('rolls back account and revocation when mandatory audit insertion fails', async () => {
  tokens.fixture = await login(disposable.email);
  const name = 'audit_' + tag.replaceAll('-', '');
  await pool.query(
    `ALTER TABLE "AuditLog" ADD CONSTRAINT ${name} CHECK ("entityId" <> '${disposable.id}'::uuid OR action <> 'USER_ROLE_CHANGED') NOT VALID`,
  );
  try {
    expect((await patch(disposable.id, { role: 'VIEWER' })).status).toBe(500);
    expect((await fetchGet('dashboard/stats', 'fixture')).status).toBe(200);
    expect(
      (await db.user.findUnique({ where: { id: disposable.id } })).role,
    ).toBe('MANAGER');
  } finally {
    await pool.query('ALTER TABLE "AuditLog" DROP CONSTRAINT ' + name);
  }
});
it('orders overlapping cross-admin changes and rechecks the losing actor inside the lock', async () => {
  expect((await patch(disposable.id, { role: 'ADMIN' })).status).toBe(200);
  tokens.fixture = await login(disposable.email);
  expect(
    (await patch(disposable.id, { role: 'VIEWER' }, 'fixture')).body.error.code,
  ).toBe('SELF_CHANGE');
  const gate = await pool.connect();
  let pending;
  try {
    await gate.query('BEGIN');
    const { rows } = await gate.query(
      'SELECT pg_backend_pid() pid,pg_advisory_xact_lock(7401,7)',
    );
    pending = Promise.all([
      patch(disposable.id, { role: 'VIEWER' }),
      patch(admin.id, { active: false }, 'fixture', 'status'),
    ]);
    let n = 0;
    const until = Date.now() + 3000;
    while (n < 2 && Date.now() < until) {
      const obs = await pool.query(
        'WITH RECURSIVE w(pid) AS (SELECT $1::int UNION SELECT a.pid FROM pg_stat_activity a JOIN w ON w.pid=ANY(pg_blocking_pids(a.pid)) WHERE a.datname=current_database()) SELECT count(*)::int-1 n FROM w',
        [rows[0].pid],
      );
      n = obs.rows[0].n;
      if (n < 2) await delay(10);
    }
    expect(n).toBe(2);
    await gate.query('COMMIT');
    expect((await pending).map((r) => r.status).sort()).toEqual([200, 403]);
    expect(
      await db.user.count({ where: { active: true, role: 'ADMIN' } }),
    ).toBe(1);
  } finally {
    await gate.query('ROLLBACK');
    gate.release();
    if (pending) await pending;
    await db.user.update({ where: { id: admin.id }, data: { active: true } });
  }
});
