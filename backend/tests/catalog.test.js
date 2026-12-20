import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeAll, afterAll, it, expect } from 'vitest';
import { createApp } from '../src/app.js';
import { auth } from '../src/config/auth.js';
import { db } from '../src/config/database.js';
import {
  databaseUrl,
  requireLocalDatabase,
} from '../src/config/environment.js';
import { recordSeedMovement } from '../prisma/demo-data.js';
import { mutate } from '../src/services/catalog.js';
if (process.env.NODE_ENV !== 'test') throw Error('Use npm run db:test');
requireLocalDatabase(databaseUrl(), 'test');
const app = createApp(),
  prefix = 'T-' + randomUUID().toUpperCase(),
  tokens = {},
  families = [];
const supplierBody = {
  name: prefix + ' supply',
  email: 'desk@example.test',
  phone: '+91 1234567890',
  address: 'Unit 2',
  contactPerson: 'Local Buyer',
};
let category, supplier, manager;
const api = (method, path, role = 'MANAGER') => {
  const call = request(app)[method]('/api/v1/' + path);
  return call.set('Authorization', 'Bearer ' + tokens[role]);
};
const product = (suffix, extra = {}) => ({
  sku: prefix + '-' + suffix,
  name: prefix + ' ' + suffix,
  description: 'Workshop stock',
  costPrice: '12.50',
  sellingPrice: '15.00',
  reorderLevel: 3,
  categoryId: category.id,
  supplierId: supplier.id,
  ...extra,
});
beforeAll(async () => {
  expect((await db.$queryRaw`SELECT current_database() AS db`)[0].db).toBe(
    'stockflow_test',
  );
  for (const role of ['ADMIN', 'MANAGER', 'VIEWER']) {
    const user = await db.user.findUniqueOrThrow({
      where: { email: role.toLowerCase() + '@stockflow.example' },
    });
    if (role === 'MANAGER') manager = user;
    const response = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', auth.origin)
      .set('X-StockFlow-Request', '1')
      .send({ email: user.email, password: process.env.DEMO_PASSWORD });
    expect(response.status).toBe(200);
    tokens[role] = response.body.data.accessToken;
    const { verifyAccess } = await import('../src/utils/security.js');
    families.push(verifyAccess(tokens[role]).sid);
  }
  category = await db.category.create({
    data: { name: prefix, description: 'Fixture' },
  });
  supplier = await db.supplier.create({ data: supplierBody });
});
afterAll(async () => {
  const products = await db.product.findMany({
    where: { sku: { startsWith: prefix } },
    select: { id: true },
  });
  const parents = await Promise.all([
    db.category.findMany({
      where: { name: { startsWith: prefix } },
      select: { id: true },
    }),
    db.supplier.findMany({
      where: { name: { startsWith: prefix } },
      select: { id: true },
    }),
  ]);
  const ids = products.map((p) => p.id),
    related = [...products, ...parents.flat()].map((p) => p.id);
  await db.$transaction([
    db.auditLog.deleteMany({ where: { entityId: { in: related } } }),
    db.stockMovement.deleteMany({ where: { productId: { in: ids } } }),
    db.product.deleteMany({ where: { id: { in: ids } } }),
    db.category.deleteMany({
      where: { id: { in: parents[0].map((p) => p.id) } },
    }),
    db.supplier.deleteMany({
      where: { id: { in: parents[1].map((p) => p.id) } },
    }),
    db.refreshToken.deleteMany({ where: { familyId: { in: families } } }),
  ]);
  await db.$disconnect();
});
it('creates normalized zero-stock products, joins parents, patches one field and audits each write', async () => {
  const body = product('CRUD');
  const r = await api('post', 'products', 'ADMIN').send({
    ...body,
    sku: ' ' + body.sku.toLowerCase() + ' ',
  });
  expect(r.status).toBe(201);
  const { id } = r.body.data;
  expect(r.body.data).toMatchObject({
    sku: body.sku,
    quantity: 0,
    category: { id: category.id },
    supplier: { id: supplier.id },
  });
  expect((await api('get', 'products/' + id, 'VIEWER')).body.data).toEqual(
    r.body.data,
  );
  const patch = await api('patch', 'products/' + id).send({
    costPrice: '11.99',
  });
  expect(patch.body.data).toMatchObject({
    id,
    costPrice: '11.99',
    sku: body.sku,
  });
  expect((await api('delete', 'products/' + id)).status).toBe(204);
  expect(
    (await api('get', 'products').query({ q: body.sku })).body.data,
  ).toHaveLength(0);
  expect(
    (await api('get', 'products').query({ q: body.sku, status: 'archived' }))
      .body.data[0].id,
  ).toBe(id);
  expect(
    (await api('patch', 'products/' + id).send({ name: 'change' })).status,
  ).toBe(409);
  const audits = await db.auditLog.findMany({ where: { entityId: id } });
  expect(audits.map((a) => a.action).sort()).toEqual([
    'ARCHIVE',
    'CREATE',
    'UPDATE',
  ]);
  expect(audits.find((a) => a.action === 'UPDATE')).toMatchObject({
    actorId: manager.id,
    metadata: { fields: ['costPrice'] },
  });
});
it('serializes duplicate SKU creation at the unique constraint', async () => {
  const results = await Promise.all(
    [1, 2].map(() => api('post', 'products').send(product('RACE'))),
  );
  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  expect(results.find((r) => r.status === 409).body).toEqual({
    error: { code: 'DUPLICATE_SKU' },
  });
});
it.each([
  { categoryId: randomUUID() },
  { supplierId: randomUUID() },
  { quantity: 2 },
  { archivedAt: null },
  { costPrice: -1 },
  { sellingPrice: '1.001' },
  { costPrice: '1000000000000' },
  { reorderLevel: -1 },
  { name: '  ' },
])('rejects invalid product create %#', async (fields) => {
  expect(
    (await api('post', 'products').send(product('BAD', fields))).status,
  ).toBe(400);
});
it('rejects stock patches, empty edits, malformed IDs and absent rows', async () => {
  const p = await db.product.findFirstOrThrow();
  for (const data of [{ quantity: 9 }, {}, { id: randomUUID() }])
    expect((await api('patch', 'products/' + p.id).send(data)).status).toBe(
      400,
    );
  expect((await api('get', 'products/bad')).status).toBe(400);
  expect((await api('get', 'products/' + randomUUID())).status).toBe(404);
});
it('filters stock by each reorder level and preserves ledger history through archive', async () => {
  const p = (await api('post', 'products').send(product('LEDGER'))).body.data;
  const move = (delta, date) =>
    db.$transaction((tx) =>
      recordSeedMovement(
        tx,
        p.id,
        manager.id,
        delta > 0 ? 'IN' : 'OUT',
        delta,
        'Verification',
        date,
      ),
    );
  await move(3, new Date(Date.now() - 60000));
  const find = async (stockStatus) =>
    (
      await api('get', 'products').query({
        q: 'ledger',
        categoryId: category.id,
        supplierId: supplier.id,
        stockStatus,
      })
    ).body.data.map((row) => row.id);
  expect(await find('low')).toEqual([p.id]);
  expect(await find('out')).toEqual([]);
  expect((await api('delete', 'products/' + p.id)).body.error.code).toBe(
    'PRODUCT_HAS_STOCK',
  );
  await api('patch', 'products/' + p.id).send({ reorderLevel: 2 });
  expect(await find('low')).toEqual([]);
  expect(await find('in-stock')).toEqual([p.id]);
  await move(-3, new Date());
  expect(await find('out')).toEqual([p.id]);
  expect(await find('low')).toEqual([]);
  expect((await api('delete', 'products/' + p.id)).status).toBe(204);
  expect(await db.stockMovement.count({ where: { productId: p.id } })).toBe(2);
});
it('sorts tied names consistently, counts all matches and applies both parent filters', async () => {
  const ids = [];
  for (const n of ['A', 'B', 'C'])
    ids.push(
      (
        await api('post', 'products').send(
          product('PAGE-' + n, { name: prefix + ' tied' }),
        )
      ).body.data.id,
    );
  const query = {
    q: prefix + ' tied',
    sortBy: 'name',
    sortOrder: 'desc',
    pageSize: 2,
    categoryId: category.id,
    supplierId: supplier.id,
  };
  const page = async (extra) =>
    (await api('get', 'products').query({ ...query, ...extra })).body;
  const first = await page({ page: 1 }),
    second = await page({ page: 2 });
  expect(first.meta).toEqual({ page: 1, pageSize: 2, total: 3, totalPages: 2 });
  expect([...first.data, ...second.data].map((v) => v.id)).toEqual(ids.sort());
  expect((await page({ supplierId: randomUUID() })).data).toEqual([]);
  expect((await page({ categoryId: randomUUID() })).data).toEqual([]);
  expect((await page({ sortBy: 'sku' })).data[0].sku).toBe(prefix + '-PAGE-C');
});
it.each([
  { page: 0 },
  { pageSize: 101 },
  { sortBy: 'passwordHash' },
  { sortOrder: 'invalid' },
  { stockStatus: 'unknown' },
  { other: 1 },
])('rejects invalid list query %#', async (q) =>
  expect((await api('get', 'products').query(q)).status).toBe(400),
);
it.each(['categories', 'suppliers'])(
  'creates, searches, reads, updates and archives %s with reference checks',
  async (path) => {
    const cat = path === 'categories',
      name = prefix + ' extra',
      input = cat
        ? { name, description: 'fixture' }
        : { ...supplierBody, name };
    const r = await api('post', path).send(input);
    expect(r.status).toBe(201);
    const { id } = r.body.data;
    if (cat)
      expect(
        (await api('post', path).send({ ...input, name: name.toLowerCase() }))
          .status,
      ).toBe(409);
    else
      expect(
        (await api('post', path).send({ ...input, email: 'bad', phone: 'x' }))
          .status,
      ).toBe(400);
    expect(
      (await api('get', path + '/' + id, 'VIEWER')).body.data._count.products,
    ).toBe(0);
    expect(
      (await api('patch', path + '/' + id).send({ name: name + ' renamed' }))
        .status,
    ).toBe(200);
    expect(
      (await api('get', path).query({ q: 'renamed', pageSize: 1 })).body.data[0]
        .id,
    ).toBe(id);
    expect((await api('delete', path + '/' + id)).status).toBe(204);
    const field = cat ? 'categoryId' : 'supplierId';
    expect(
      (await api('post', 'products').send(product('ARCHIVED', { [field]: id })))
        .status,
    ).toBe(409);
    const linked = await api('post', 'products').send(
      product(cat ? 'LINK-C' : 'LINK-S'),
    );
    expect(linked.status).toBe(201);
    expect(
      (await api('delete', path + '/' + (cat ? category : supplier).id)).status,
    ).toBe(409);
  },
);
it.each(['products', 'categories', 'suppliers'])(
  'requires authentication and protects every %s mutation',
  async (path) => {
    expect((await request(app).get('/api/v1/' + path)).status).toBe(401);
    for (const method of ['post', 'patch', 'delete'])
      expect(
        (
          await api(
            method,
            path + (method === 'post' ? '' : '/' + randomUUID()),
            'VIEWER',
          ).send({})
        ).status,
      ).toBe(403);
  },
);
it('serializes parent archiving against a simultaneous product assignment', async () => {
  const parent = await db.category.create({
    data: { name: prefix + ' concurrent', description: 'Fixture' },
  });
  const [archive, create] = await Promise.all([
    api('delete', 'categories/' + parent.id),
    api('post', 'products').send(product('ASSIGN', { categoryId: parent.id })),
  ]);
  if (archive.status === 204) {
    expect(create.status).toBe(409);
  } else {
    expect(archive.status).toBe(409);
    expect(create.status).toBe(201);
  }
  const saved = await db.category.findUniqueOrThrow({
    where: { id: parent.id },
    include: { products: true },
  });
  expect(saved.archivedAt === null || saved.products.length === 0).toBe(true);
});
it('treats SQL wildcard characters as literal search text', async () => {
  const p = await api('post', 'products').send(
    product('SEARCH', { name: prefix + ' 50%_pack' }),
  );
  expect(p.status).toBe(201);
  const result = await api('get', 'products').query({
    q: '%_',
    categoryId: category.id,
  });
  expect(result.body.data.map((row) => row.id)).toEqual([p.body.data.id]);
});
it('rolls back a catalog change when the mandatory audit actor is missing', async () => {
  const name = prefix + ' rollback';
  await expect(
    mutate(
      'category',
      null,
      { name, description: 'rollback' },
      randomUUID(),
      'CREATE',
    ),
  ).rejects.toThrow();
  expect(await db.category.count({ where: { name } })).toBe(0);
});
