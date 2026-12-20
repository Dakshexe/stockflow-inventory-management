import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import bcrypt from 'bcrypt';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/config/database.js';
import {
  databaseUrl,
  requireLocalDatabase,
} from '../src/config/environment.js';
import { seedDemo, recordSeedMovement } from '../prisma/demo-data.js';
import { formatCurrency } from '../../frontend/src/utils/currency.js';

if (process.env.NODE_ENV !== 'test')
  throw new Error('Run through npm run db:test.');
requireLocalDatabase(databaseUrl(), 'test');
const pool = new pg.Pool({ connectionString: databaseUrl(), max: 3 });
let product;
let actor;
let sessionsBeforeSeed;
beforeAll(async () => {
  const { rows } = await pool.query('SELECT current_database() AS db');
  expect(rows[0].db).toBe('stockflow_test');
  sessionsBeforeSeed = await db.refreshToken.findMany({
    select: { id: true },
    orderBy: { id: 'asc' },
  });
  await seedDemo();
  product = await db.product.findUniqueOrThrow({ where: { sku: 'SF-002' } });
  actor = await db.user.findUniqueOrThrow({
    where: { email: 'manager@stockflow.example' },
    select: { id: true },
  });
}, 60000);
afterAll(async () => {
  await Promise.all([db.$disconnect(), pool.end()]);
});

describe('persistent demo fixture', () => {
  it('has the catalog sizes, boundary balances and attributed movements', async () => {
    const products = await db.product.findMany();
    expect(products).toHaveLength(36);
    expect(products.filter((p) => p.quantity === 0)).toHaveLength(6);
    expect(
      products.filter((p) => p.quantity > 0 && p.quantity <= p.reorderLevel),
    ).toHaveLength(12);
    expect(await db.category.count()).toBe(6);
    expect(await db.supplier.count()).toBe(6);
    expect(await db.stockMovement.count()).toBe(78);
    expect(
      await db.stockMovement.count({ where: { actor: { role: 'VIEWER' } } }),
    ).toBe(0);
  });
  it('reconciles each continuous ledger from zero to the stored balance', async () => {
    const sql = readFileSync(
      new URL('../prisma/verify-ledger.sql', import.meta.url),
      'utf8',
    );
    expect((await pool.query(sql)).rows).toEqual([]);
  });
  it('installs three roles with bcrypt hashes and no preissued session', async () => {
    const users = await db.user.findMany({ orderBy: { role: 'asc' } });
    expect(users.map((user) => user.role)).toEqual([
      'ADMIN',
      'MANAGER',
      'VIEWER',
    ]);
    for (const user of users)
      expect(
        await bcrypt.compare(process.env.DEMO_PASSWORD, user.passwordHash),
      ).toBe(true);
    expect(
      await db.refreshToken.findMany({
        select: { id: true },
        orderBy: { id: 'asc' },
      }),
    ).toEqual(sessionsBeforeSeed);
  });
  it('leaves existing ids, balances, history and credentials intact on rerun', async () => {
    async function snapshot() {
      return Promise.all([
        db.product.findMany({ orderBy: { id: 'asc' } }),
        db.stockMovement.findMany({ orderBy: { id: 'asc' } }),
        db.user.findMany({
          orderBy: { id: 'asc' },
          select: { id: true, updatedAt: true },
        }),
        db.auditLog.count(),
        db.category.count(),
        db.supplier.count(),
      ]);
    }
    const before = await snapshot();
    expect(await seedDemo()).toBe('already seeded');
    expect(await snapshot()).toEqual(before);
  });
  it('keeps exact prices through aggregation and formats INR centrally', async () => {
    expect(product.costPrice.toFixed(2)).toBe('138.00');
    expect(
      (
        await pool.query(
          'SELECT sum(quantity * "costPrice") AS value FROM "Product"',
        )
      ).rows[0].value,
    ).toBe('63927.25');
    expect(formatCurrency('123456.75')).toBe('₹1,23,456.75');
  });
});

const checks = [
  [
    'negative stock',
    'UPDATE "Product" SET quantity = -1 WHERE id = $1',
    '23514',
    'product_stock_nonnegative',
  ],
  [
    'negative reorder level',
    'UPDATE "Product" SET "reorderLevel" = -1 WHERE id = $1',
    '23514',
    'product_stock_nonnegative',
  ],
  [
    'negative cost',
    'UPDATE "Product" SET "costPrice" = -1 WHERE id = $1',
    '23514',
    'product_prices_valid',
  ],
  [
    'NaN selling price',
    `UPDATE "Product" SET "sellingPrice" = 'NaN' WHERE id = $1`,
    '23514',
    'product_prices_valid',
  ],
  [
    'stocked archive',
    'UPDATE "Product" SET "archivedAt" = now() WHERE id = $1',
    '23514',
    'product_archive_empty',
  ],
  [
    'duplicate SKU',
    `UPDATE "Product" SET sku = 'SF-001' WHERE id = $1`,
    '23505',
    'Product_sku_key',
  ],
  [
    'noncanonical SKU',
    `UPDATE "Product" SET sku = 'sf-101' WHERE id = $1`,
    '23514',
    'product_sku_canonical',
  ],
  [
    'missing category',
    'UPDATE "Product" SET "categoryId" = gen_random_uuid() WHERE id = $1',
    '23503',
    'Product_categoryId_fkey',
  ],
  [
    'deleting a referenced supplier',
    'DELETE FROM "Supplier" WHERE id = (SELECT "supplierId" FROM "Product" WHERE id = $1)',
    '23001',
    'Product_supplierId_fkey',
  ],
  [
    'broken movement arithmetic',
    'UPDATE "StockMovement" SET "updatedQuantity" = 12345 WHERE "productId" = $1',
    '23514',
    'movement_balances_valid',
  ],
  [
    'wrong movement direction',
    `UPDATE "StockMovement" SET type = 'OUT' WHERE type = 'IN' AND "productId" = $1`,
    '23514',
    'movement_direction_valid',
  ],
  [
    'missing reason',
    `UPDATE "StockMovement" SET reason = '' WHERE "productId" = $1`,
    '23514',
    'movement_reason_present',
  ],
];
describe('PostgreSQL constraints', () => {
  it.each(checks)('rejects %s', async (_label, sql, code, constraint) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await expect(client.query(sql, [product.id])).rejects.toMatchObject({
        code,
        constraint,
      });
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
  it('enforces token lifetime', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await expect(
        client.query(
          'INSERT INTO "RefreshToken" ("userId",digest,"familyId","expiresAt") VALUES ($1,$2,$3,now())',
          [actor.id, randomUUID(), randomUUID()],
        ),
      ).rejects.toMatchObject({
        code: '23514',
        constraint: 'token_lifetime_valid',
      });
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
  it('rolls back an already-written balance when the movement insert fails', async () => {
    const before = await db.stockMovement.count();
    await expect(
      db.$transaction((tx) =>
        recordSeedMovement(tx, product.id, actor.id, 'IN', 1, '', new Date()),
      ),
    ).rejects.toThrow();
    expect(
      (await db.product.findUniqueOrThrow({ where: { id: product.id } }))
        .quantity,
    ).toBe(product.quantity);
    expect(await db.stockMovement.count()).toBe(before);
  });
  it('holds a product row lock against another connection until rollback', async () => {
    const first = await pool.connect();
    const second = await pool.connect();
    const query =
      'SELECT quantity FROM "Product" WHERE id=$1 FOR UPDATE NOWAIT';
    try {
      await first.query('BEGIN');
      await first.query(query, [product.id]);
      await expect(second.query(query, [product.id])).rejects.toMatchObject({
        code: '55P03',
      });
      await first.query('ROLLBACK');
      expect((await second.query(query, [product.id])).rowCount).toBe(1);
    } finally {
      await first.query('ROLLBACK');
      first.release();
      second.release();
    }
  });
});
describe('seed destination guard', () => {
  it.each([
    ['postgresql://localhost/stockflow_dev', 'production'],
    ['postgresql://localhost/stockflow_dev', 'test'],
    ['postgresql://example.com/stockflow_test', 'test'],
    ['postgresql://localhost/stockflow_test?host=elsewhere', 'test'],
  ])('rejects unsafe target %s in %s', (url, mode) => {
    expect(() => requireLocalDatabase(url, mode)).toThrow();
  });
});
