import { once } from 'node:events';
import { performance } from 'node:perf_hooks';
import { cpus, release } from 'node:os';
import { requireLocalDatabase } from '../src/config/environment.js';
if (process.env.NODE_ENV === 'production')
  throw Error('Local test environment required');
requireLocalDatabase(process.env.TEST_DATABASE_URL, 'test');
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.NODE_ENV = 'test';
const { db } = await import('../src/config/database.js');
const { createApp } = await import('../src/app.js');
const { login } = await import('../src/services/auth.js');
const { verifyAccess } = await import('../src/utils/security.js');
const { Prisma } = await import('../generated/prisma/client.ts');
const { sql } = Prisma;
let server, familyId;
try {
  const [info] =
    await db.$queryRaw`SELECT current_database() AS db,current_setting('server_version') AS version`;
  if (info.db !== 'stockflow_test') throw Error('Wrong database');
  const session = await login({
    email: 'admin@stockflow.example',
    password: process.env.DEMO_PASSWORD,
  });
  familyId = verifyAccess(session.accessToken).sid;
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const p = await db.product.findFirstOrThrow({
    where: { archivedAt: null },
    orderBy: { sku: 'asc' },
  });
  const result = {
    node: process.version,
    os: release(),
    cpu: cpus()[0].model,
    postgres: info.version,
    counts: {},
    requestsPerRoute: 20,
    concurrency: 1,
    latency: {},
    plans: {},
  };
  for (const name of [
    'product',
    'category',
    'supplier',
    'stockMovement',
    'auditLog',
    'user',
  ])
    result.counts[name] = await db[name].count();
  for (const [label, path] of Object.entries({
    products: 'products',
    filtered: 'products?q=carton',
    details: 'products/' + p.id,
    history: 'stock/movements',
    dashboard: 'dashboard/stats?range=30',
    valuation: 'reports/valuation',
    csv: 'reports/export?kind=valuation',
    audit: 'audit-logs',
    users: 'users',
  })) {
    const times = [];
    let errors = 0;
    for (let i = 0; i <= 20; i++) {
      const start = performance.now();
      const response = await globalThis.fetch(
        'http://127.0.0.1:' + server.address().port + '/api/v1/' + path,
        { headers: { Authorization: 'Bearer ' + session.accessToken } },
      );
      await response.arrayBuffer();
      if (!response.ok) errors++;
      if (i) times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    result.latency[label] = {
      median: +((times[9] + times[10]) / 2).toFixed(2),
      p95: +times[18].toFixed(2),
      errors,
    };
    if (errors) process.exitCode = 1;
  }
  const plans = {
    search: sql`SELECT id FROM "Product" WHERE name ILIKE '%carton%'`,
    parents: sql`SELECT id FROM "Product" WHERE "categoryId"=${p.categoryId}::uuid AND "supplierId"=${p.supplierId}::uuid`,
    stock: sql`SELECT id FROM "Product" WHERE quantity>0 AND quantity<="reorderLevel" ORDER BY quantity,id`,
    history: sql`SELECT id FROM "StockMovement" WHERE "createdAt">=now()-interval '30 days' ORDER BY "createdAt" DESC,id DESC LIMIT 25 OFFSET 25`,
    valuation: sql`SELECT SUM(quantity*"costPrice") FROM "Product" WHERE "archivedAt" IS NULL`,
    audit: sql`SELECT id FROM "AuditLog" WHERE action='LOGIN' ORDER BY "createdAt" DESC,id DESC LIMIT 25`,
    users: sql`SELECT id FROM "User" WHERE role='ADMIN' AND active`,
  };
  for (const [name, query] of Object.entries(plans)) {
    const [r] =
      await db.$queryRaw`EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) ${query}`;
    const plan = r['QUERY PLAN'][0];
    function nodes(p) {
      return [
        [p['Node Type'], p['Plan Rows'], p['Actual Rows']],
        ...(p.Plans || []).flatMap(nodes),
      ];
    }
    result.plans[name] = {
      ms: plan['Execution Time'],
      nodes: nodes(plan.Plan),
    };
  }
  console.info('PERFORMANCE ' + JSON.stringify(result));
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (familyId) await db.refreshToken.deleteMany({ where: { familyId } });
  await db.$disconnect();
}
