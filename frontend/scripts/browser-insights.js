import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { readFile } from 'node:fs/promises';
import { accessibilityCheck } from './accessibility.js';
export async function verifyInsights({
  browser,
  page,
  origin,
  db,
  output,
  sku,
  observe,
  families,
}) {
  const go = (path) => page.goto(origin + path);
  await go('/users');
  await page.getByRole('heading', { name: 'Access restricted' }).waitFor();
  await go('/dashboard');
  await page.getByText('Active products', { exact: true }).waitFor();
  const c = await db.product.aggregate({
    where: { archivedAt: null },
    _count: true,
    _sum: { quantity: true },
  });
  const metric = (label) =>
    page
      .locator('.metric')
      .filter({ has: page.getByText(label, { exact: true }) })
      .locator('strong');
  assert.equal(await metric('Active products').textContent(), String(c._count));
  assert.equal(
    await metric('Units on hand').textContent(),
    String(c._sum.quantity),
  );
  const range = page.waitForResponse((r) =>
    r.url().includes('/dashboard/stats?range=7'),
  );
  await page.getByLabel('Movement period').selectOption('7');
  assert.equal((await (await range).json()).data.trend.length, 7);
  await page.getByText('Daily stock activity', { exact: true }).waitFor();
  await page.screenshot({
    path: output + 'dashboard-desktop.png',
    fullPage: true,
  });
  await page.getByLabel('Toggle theme').click();
  await page.screenshot({
    path: output + 'dashboard-dark.png',
    fullPage: true,
  });
  await page.getByLabel('Toggle theme').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(
    () => document.documentElement.scrollWidth <= innerWidth,
  );
  await page.screenshot({
    path: output + 'dashboard-mobile.png',
    fullPage: true,
  });
  await page.getByLabel('Open navigation').click();
  await page
    .getByRole('dialog')
    .getByRole('link', { name: 'Reports', exact: true })
    .click();
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.getByLabel('Search report').fill(sku);
  await page.getByText('1 matching records', { exact: false }).waitFor();
  await page.screenshot({ path: output + 'reports.png', fullPage: true });
  await accessibilityCheck(page, 'reports');
  const started = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CSV' }).click();
  const download = await started;
  const csv = await readFile(await download.path(), 'utf8');
  assert(csv.includes(sku));
  assert.equal(csv.trim().split('\r\n').length, 2);
  const email = 'ui-' + randomUUID() + '@example.test';
  const template = await db.user.findUniqueOrThrow({
    where: { email: 'viewer@stockflow.example' },
    select: { passwordHash: true },
  });
  const user = await db.user.create({
    data: { ...template, email, name: 'Disposable operator' },
  });
  const contexts = [];
  async function login(address) {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 960 },
    });
    contexts.push(ctx);
    const p = await ctx.newPage();
    observe(p);
    await p.goto(origin + '/login');
    await p.getByLabel('Email address').fill(address);
    await p
      .getByLabel('Password', { exact: true })
      .fill(process.env.DEMO_PASSWORD);
    const authenticated = p.waitForResponse((r) =>
      r.url().endsWith('/auth/login'),
    );
    await p.getByRole('button', { name: 'Sign in', exact: true }).click();
    const { verifyAccess } =
      await import('../../backend/src/utils/security.js');
    families.add(
      verifyAccess((await (await authenticated).json()).data.accessToken).sid,
    );
    await p.getByRole('heading', { name: 'Overview', exact: true }).waitFor();
    return p;
  }
  try {
    const admin = await login('admin@stockflow.example'),
      viewer = await login(email);
    await viewer.goto(origin + '/audit-logs');
    await viewer.getByRole('heading', { name: 'Access restricted' }).waitFor();
    await admin.goto(origin + '/audit-logs');
    await admin.locator('tbody tr').first().waitFor();
    await admin.screenshot({ path: output + 'audit-logs.png', fullPage: true });
    await admin.locator('tbody a').first().click();
    await admin.getByRole('heading', { name: 'Audit event' }).waitFor();
    await admin.goto(origin + '/users');
    await admin.getByRole('link', { name: user.name }).waitFor();
    await admin.screenshot({ path: output + 'users.png', fullPage: true });
    await accessibilityCheck(admin, 'users');
    await admin.getByRole('link', { name: user.name }).click();
    await admin.getByRole('button', { name: 'Change role' }).click();
    await admin.getByLabel('New role').selectOption('MANAGER');
    await admin.getByRole('button', { name: 'Confirm change' }).click();
    await admin.getByRole('dialog').waitFor({ state: 'hidden' });
    assert.equal(
      (await db.user.findUniqueOrThrow({ where: { id: user.id } })).role,
      'MANAGER',
    );
    await viewer.goto(origin + '/dashboard');
    await viewer.getByRole('heading', { name: 'Welcome back' }).waitFor();
    const manager = await login(email);
    await admin.getByRole('button', { name: 'Deactivate account' }).click();
    await admin.getByRole('button', { name: 'Confirm change' }).click();
    await admin.getByRole('dialog').waitFor({ state: 'hidden' });
    await manager.goto(origin + '/reports');
    await manager.getByRole('heading', { name: 'Welcome back' }).waitFor();
  } finally {
    for (const ctx of contexts) await ctx.close();
    await db.$transaction([
      db.auditLog.deleteMany({
        where: { OR: [{ actorId: user.id }, { entityId: user.id }] },
      }),
      db.refreshToken.deleteMany({ where: { userId: user.id } }),
      db.user.delete({ where: { id: user.id } }),
    ]);
  }
}
