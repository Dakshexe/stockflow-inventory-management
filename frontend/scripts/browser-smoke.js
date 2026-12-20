import assert from 'node:assert/strict';
import process from 'node:process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import { accessibilityCheck, verifyAccessibility } from './accessibility.js';
import { verifyInsights } from './browser-insights.js';
import { requireLocalDatabase } from '../../backend/src/config/environment.js';

if (process.env.NODE_ENV === 'production')
  throw Error('Requires the local test database.');
requireLocalDatabase(process.env.TEST_DATABASE_URL, 'test');
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.NODE_ENV = 'test';
const { db } = await import('../../backend/src/config/database.js');
assert.equal(
  (await db.$queryRaw`SELECT current_database() AS name`)[0].name,
  'stockflow_test',
);
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
assert(existsSync(dist + 'index.html'), 'Build the frontend first');
const output = fileURLToPath(
  new URL('../../output/playwright/', import.meta.url),
);
mkdirSync(output, { recursive: true });
const express = createRequire(
  new URL('../../backend/package.json', import.meta.url),
)('express');
const gateway = express(),
  server = createServer(gateway);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
process.env.APP_ORIGIN = origin;
const { createApp } = await import('../../backend/src/app.js');
const api = createApp();
gateway.use((req, res, next) =>
  req.path.startsWith('/api/') ? api(req, res, next) : next(),
);
gateway.use(
  createRequire(new URL('../../backend/package.json', import.meta.url))(
    'helmet',
  )(),
);
gateway.use(express.static(dist));
gateway.get('/{*path}', (req, res) => res.sendFile(dist + 'index.html'));
const sku = 'UI-' + randomUUID().toUpperCase(),
  name = 'Browser verification carton',
  families = new Set(),
  issues = [];
let browser;
try {
  const executablePath =
    process.env.CHROMIUM_PATH ||
    [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      '/usr/bin/chromium',
      '/usr/bin/google-chrome',
    ].find(existsSync);
  assert(executablePath, 'Set CHROMIUM_PATH to an installed Chromium browser.');
  browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
  });
  function observe(p) {
    p.on('response', (r) => {
      if (
        r.status() >= 400 &&
        !(r.url().endsWith('/auth/refresh') && r.status() === 401) &&
        !(r.url().endsWith('/stock/adjust') && r.status() === 409)
      )
        issues.push(
          'Unexpected HTTP ' + r.status() + ' ' + new URL(r.url()).pathname,
        );
    });
    p.on('pageerror', (e) => issues.push(e.message));
    p.on('console', (m) => {
      if (
        m.type() === 'error' &&
        !/Failed to load resource|net::ERR_FAILED/.test(m.text())
      )
        issues.push(m.text());
    });
  }
  context.on('page', observe);
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await page.goto(origin);
  await page.getByRole('heading', { name: 'Welcome back' }).waitFor();
  await accessibilityCheck(page, 'login');
  await page.screenshot({ path: output + 'login.png' });
  await page.getByLabel('Email address').fill('manager@stockflow.example');
  await page
    .getByLabel('Password', { exact: true })
    .fill(process.env.DEMO_PASSWORD);
  const login = page.waitForResponse((r) => r.url().endsWith('/auth/login'));
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const { verifyAccess } = await import('../../backend/src/utils/security.js');
  families.add(verifyAccess((await (await login).json()).data.accessToken).sid);
  await page.getByRole('heading', { name: 'Overview', exact: true }).waitFor();
  await page.screenshot({ path: output + 'overview-desktop.png' });
  const tab = await context.newPage();
  await page.goto(origin + '/dashboard');
  const units = page
    .locator('.metric')
    .filter({ has: page.getByText('Units on hand', { exact: true }) })
    .locator('strong');
  await units.waitFor();
  await accessibilityCheck(page, 'dashboard');
  const beforeUnits = Number(await units.textContent());
  await page.goto(origin);
  await Promise.all([tab.goto(origin + '/products'), page.reload()]);
  await tab.getByRole('heading', { name: 'Product catalog' }).waitFor();
  await page.getByRole('heading', { name: 'Overview', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Search catalog' }).click();
  await page.getByText('Corrugated carton 12 inch', { exact: true }).waitFor();
  await page.screenshot({ path: output + 'products-desktop.png' });
  await accessibilityCheck(page, 'products');
  await page.getByRole('button', { name: 'New product' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  await page.keyboard.press('Tab');
  assert(await dialog.evaluate((el) => el.contains(document.activeElement)));
  await page.keyboard.press('Escape');
  assert(
    await page
      .getByRole('button', { name: 'New product' })
      .evaluate((el) => el === document.activeElement),
  );
  await page.keyboard.press('Enter');
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  await dialog.getByLabel('SKU', { exact: true }).fill(sku);
  await dialog.getByLabel('Description').fill('Isolated browser test fixture');
  for (const [field, choice] of [
    ['Category', 'Packaging'],
    ['Supplier', 'Deccan Packworks'],
  ]) {
    await dialog.getByRole('button', { name: field, exact: true }).click();
    await page
      .getByRole('dialog', { name: 'Select ' + field.toLowerCase() })
      .getByRole('button', { name: new RegExp(choice) })
      .click();
  }
  await dialog.getByLabel('Cost price').fill('12.50');
  await dialog.getByLabel('Selling price').fill('15.00');
  await dialog.getByLabel('Reorder level').fill('2');
  await dialog.getByRole('button', { name: 'Create product' }).click();
  await page.getByLabel('Search name or SKU…').fill(sku);
  await page.getByRole('link', { name, exact: true }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog.getByLabel('Description').fill('Verified lifecycle update');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('Verified lifecycle update', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Receive stock' }).click();
  await page.getByLabel('Quantity', { exact: true }).fill('4');
  await page.getByLabel('Movement reason').fill('Disposable browser receipt');
  const requests = [];
  await page.route('**/api/v1/stock/in', async (route) => {
    const r = await route.fetch();
    requests.push({
      key: route.request().headers()['idempotency-key'],
      status: r.status(),
    });
    if (requests.length === 1) await route.abort('failed');
    else await route.fulfill({ response: r });
  });
  await page
    .getByRole('button', { name: 'Receive stock', exact: true })
    .click();
  await page.getByRole('button', { name: 'Retry original request' }).click();
  await page.getByRole('link', { name: 'View movement' }).click();
  assert.deepEqual(
    requests.map((r) => r.status),
    [201, 200],
  );
  assert.equal(requests[0].key, requests[1].key);
  const fixture = await db.product.findUniqueOrThrow({ where: { sku } });
  assert.equal(fixture.quantity, 4);
  assert.equal(
    await db.stockMovement.count({ where: { productId: fixture.id } }),
    1,
  );
  await page.getByRole('heading', { name: 'Receipt', exact: true }).waitFor();
  await page.goto(origin + '/stock/adjust?productId=' + fixture.id);
  await page.getByText('4 units', { exact: true }).waitFor();
  await page.getByLabel('Physically counted quantity').fill('2');
  await page.getByLabel('Movement reason').fill('Physical count');
  await tab.goto(origin + '/stock/out?productId=' + fixture.id);
  await tab.getByLabel('Quantity', { exact: true }).fill('1');
  await tab.getByLabel('Movement reason').fill('Disposable dispatch');
  await tab.getByRole('button', { name: 'Issue stock', exact: true }).click();
  await tab.getByRole('link', { name: 'View movement' }).waitFor();
  const conflict = page.waitForResponse((r) =>
    r.url().endsWith('/stock/adjust'),
  );
  await page.getByRole('button', { name: 'Adjust stock', exact: true }).click();
  assert.equal((await (await conflict).json()).error.code, 'STALE_COUNT');
  await page.getByRole('button', { name: 'Review latest balance' }).click();
  await page.getByText('3 units', { exact: true }).waitFor();
  await page.getByLabel('Physically counted quantity').fill('2');
  await page.getByLabel('Movement reason').fill('Reviewed count');
  await page.getByRole('button', { name: 'Adjust stock', exact: true }).click();
  await page.getByRole('link', { name: 'View movement' }).waitFor();
  assert.equal(
    (await db.product.findUniqueOrThrow({ where: { id: fixture.id } }))
      .quantity,
    2,
  );
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Dashboard', exact: true })
    .click();
  await units.waitFor();
  assert.equal(Number(await units.textContent()), beforeUnits + 2);
  await verifyInsights({
    browser,
    page,
    origin,
    db,
    output,
    sku,
    observe,
    families,
  });
  await page.goto(origin + '/stock/out?productId=' + fixture.id);
  await page.getByLabel('Quantity', { exact: true }).fill('2');
  await page
    .getByLabel('Movement reason')
    .fill('Complete disposable lifecycle');
  await page.getByRole('button', { name: 'Issue stock', exact: true }).click();
  await page.getByRole('link', { name: 'View movement' }).waitFor();
  await page.goto(origin + '/products/' + fixture.id);
  await page.getByRole('button', { name: 'Archive', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm archive' }).click();
  await page.getByText('Archived', { exact: true }).first().waitFor();
  assert(
    (await db.product.findUniqueOrThrow({ where: { id: fixture.id } }))
      .archivedAt,
  );
  await page.goto(origin + '/products');
  await page.getByLabel('Toggle theme').click();
  await page.reload();
  await page.getByText('Corrugated carton 12 inch', { exact: true }).waitFor();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  await page.screenshot({ path: output + 'products-dark.png' });
  await page.getByLabel('Toggle theme').click();
  await page.goto(origin + '/');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('heading', { name: 'Overview', exact: true }).waitFor();
  await page.screenshot({ path: output + 'overview-mobile.png' });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    'Mobile page overflow',
  );
  await page.getByLabel('Open navigation').click();
  await page
    .getByRole('dialog')
    .getByRole('link', { name: 'Products', exact: true })
    .click();
  await page.getByRole('heading', { name: 'Products', exact: true }).waitFor();
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    'Mobile catalog overflow',
  );
  await tab.goto(origin + '/account');
  await tab.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('heading', { name: 'Welcome back' }).waitFor();
  assert.deepEqual(issues, []);
  verifyAccessibility();
  console.info(
    'Browser smoke passed: login, two-tab restore, catalog create, keyed retry, movement detail, mobile navigation, logout and screenshots. No unexpected console or page errors.',
  );
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  const p = await db.product.findUnique({ where: { sku } });
  if (p) {
    const rows = await db.stockMovement.findMany({
      where: { productId: p.id },
      select: { id: true },
    });
    await db.$transaction([
      db.auditLog.deleteMany({
        where: { entityId: { in: [p.id, ...rows.map((m) => m.id)] } },
      }),
      db.stockMovement.deleteMany({ where: { productId: p.id } }),
      db.product.delete({ where: { id: p.id } }),
    ]);
  }
  await db.refreshToken.deleteMany({
    where: { familyId: { in: [...families] } },
  });
  await db.$disconnect();
}
