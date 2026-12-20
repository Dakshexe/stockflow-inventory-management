import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { X509Certificate, createHash } from 'node:crypto';
import process from 'node:process';
import { chromium } from 'playwright-core';
const cert = new X509Certificate(readFileSync('.release/tls/cert.pem'));
const pin = createHash('sha256')
  .update(cert.publicKey.export({ type: 'spki', format: 'der' }))
  .digest('base64');
const executablePath =
  process.env.CHROMIUM_PATH ||
  [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find(existsSync);
const browser = await chromium.launch({
  executablePath,
  args: ['--ignore-certificate-errors-spki-list=' + pin],
});
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('https://localhost:18443/dashboard');
  await page.getByLabel('Email address').fill('operator@example.test');
  await page
    .getByLabel('Password', { exact: true })
    .fill(readFileSync('.release/rehearsal-password', 'utf8'));
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('heading', { name: 'Overview', exact: true }).waitFor();
  const cookie = (await context.cookies()).find(
    (x) => x.name === 'stockflow_refresh',
  );
  assert(
    cookie.httpOnly &&
      cookie.secure &&
      cookie.path === '/api/v1/auth' &&
      cookie.sameSite === 'Lax',
  );
  await page.goto('https://localhost:18443/dashboard');
  await page.getByText('Active products', { exact: true }).waitFor();
  assert(
    (await context.cookies()).find((x) => x.name === cookie.name).value !==
      cookie.value,
  );
  await page.goto('https://localhost:18443/account');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('heading', { name: 'Welcome back' }).waitFor();
  console.info('Chromium HTTPS login, deep link, rotation and logout passed.');
} finally {
  await browser.close();
}
