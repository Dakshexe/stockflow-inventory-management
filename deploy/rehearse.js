// Run only against the local disposable release project.
import assert from 'node:assert/strict';
import https from 'node:https';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const origin = 'https://localhost:18443',
  ca = readFileSync('.release/tls/cert.pem');
const compose = (args, input) =>
  execFileSync(
    'docker',
    [
      'compose',
      '-p',
      'stockflow-release',
      '--env-file',
      '.release/local.env',
      '-f',
      'compose.prod.yml',
      ...args,
    ],
    { input, encoding: 'utf8' },
  );
const email = 'operator@example.test',
  file = '.release/rehearsal-password';
if (!existsSync(file)) {
  const generated = randomBytes(24).toString('hex');
  writeFileSync(file, generated, { mode: 0o600, flag: 'wx' });
  compose(
    [
      'exec',
      '-T',
      '-e',
      'ADMIN_EMAIL=' + email,
      '-e',
      'ADMIN_NAME=Local operator',
      'api',
      'node',
      'backend/scripts/bootstrap.js',
    ],
    generated,
  );
}
const password = readFileSync(file, 'utf8');
let token = '',
  cookie = '';
async function call(path, method = 'GET', body, expected = 200) {
  const result = await new Promise((resolve, reject) => {
    const req = https.request(
      origin + path,
      {
        ca,
        family: 4,
        method,
        headers: {
          Origin: origin,
          'X-StockFlow-Request': '1',
          ...(cookie ? { Cookie: cookie } : {}),
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
      },
      (res) => {
        let text = '';
        res.setEncoding('utf8');
        res.on('data', (s) => (text += s));
        res.on('end', () =>
          resolve({ text, headers: res.headers, status: res.statusCode }),
        );
      },
    );
    req.on('error', reject);
    req.end(body ? JSON.stringify(body) : undefined);
  });
  assert.equal(result.status, expected, path);
  const set = result.headers['set-cookie']?.[0];
  if (set) {
    for (const flag of [
      'Secure',
      'HttpOnly',
      'SameSite=Lax',
      'Path=/api/v1/auth',
    ])
      assert(set.includes(flag));
    cookie = set.split(';')[0];
  }
  return result.headers['content-type']?.includes('application/json')
    ? JSON.parse(result.text).data
    : result.text;
}
const api = (path, ...args) => call('/api/v1/' + path, ...args);
await api('live');
await api('health');
assert((await call('/dashboard')).includes('id="root"'));
await api('missing', 'GET', null, 404);
token = (await api('auth/login', 'POST', { email, password })).accessToken;
const previous = cookie;
token = (await api('auth/refresh', 'POST')).accessToken;
assert.notEqual(previous, cookie);
const tag = randomUUID(),
  name = 'Verification ' + tag,
  description = 'Disposable fixture';
const category = await api('categories', 'POST', { name, description }, 201);
const supplier = await api(
  'suppliers',
  'POST',
  {
    name,
    email,
    contactPerson: 'Operator',
    phone: '1234567890',
    address: 'Test warehouse',
  },
  201,
);
const product = await api(
  'products',
  'POST',
  {
    name,
    description,
    sku: 'SF-' + tag.toUpperCase(),
    costPrice: '2.50',
    sellingPrice: '3.00',
    quantity: undefined,
    reorderLevel: 1,
    categoryId: category.id,
    supplierId: supplier.id,
  },
  201,
);
await api('products/' + product.id, 'PATCH', { name: name + ' edited' });
for (const [type, quantity] of [
  ['in', 3],
  ['out', 3],
])
  await api(
    'stock/' + type,
    'POST',
    { productId: product.id, quantity, reason: 'Packaging rehearsal' },
    201,
  );
await api('dashboard/stats');
assert(
  (await api('reports/export?kind=valuation&q=' + tag)).includes(product.sku),
);
await api('products/' + product.id, 'DELETE', null, 204);
await api('audit-logs');
await api('users');
const viewerEmail = tag + '@example.test',
  u = await api(
    'auth/register',
    'POST',
    { name, email: viewerEmail, password },
    201,
  );
const admin = token;
token = (await api('auth/login', 'POST', { email: viewerEmail, password }))
  .accessToken;
await api('users', 'GET', null, 403);
token = admin;
await api('users/' + u.id + '/role', 'PATCH', { role: 'MANAGER' });
token = (await api('auth/login', 'POST', { email: viewerEmail, password }))
  .accessToken;
await api('audit-logs', 'GET', null, 403);
await api('auth/logout', 'POST', undefined, 204);
await api('auth/me', 'GET', null, 401);
console.info('Production HTTPS rehearsal passed.');
