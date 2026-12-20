import { beforeAll, afterAll, it, expect, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { randomBytes, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { db } from '../src/config/database.js';
import { createApp } from '../src/app.js';
import { auth } from '../src/config/auth.js';
import {
  databaseUrl,
  requireLocalDatabase,
} from '../src/config/environment.js';
import { verifyAccess } from '../src/utils/security.js';
requireLocalDatabase(databaseUrl(), 'test');
const app = createApp();
let token, sid;
beforeAll(async () => {
  expect((await db.$queryRaw`SELECT current_database() AS name`)[0].name).toBe(
    'stockflow_test',
  );
  const r = await request(app)
    .post('/api/v1/auth/login')
    .set('Origin', auth.origin)
    .set('X-StockFlow-Request', '1')
    .send({
      email: 'viewer@stockflow.example',
      password: process.env.DEMO_PASSWORD,
    });
  expect(r.status).toBe(200);
  token = r.body.data.accessToken;
  sid = verifyAccess(token).sid;
});
afterAll(async () => {
  if (sid) await db.refreshToken.deleteMany({ where: { familyId: sid } });
  await db.$disconnect();
});
it('distinguishes live process from database readiness and sanitizes failures', async () => {
  const probe = vi
    .spyOn(db, '$queryRaw')
    .mockRejectedValueOnce(Error('private diagnostic'));
  try {
    expect((await request(app).get('/api/v1/live')).body).toEqual({
      data: { live: true },
    });
    const r = await request(app).get('/api/v1/health');
    expect(r.status).toBe(503);
    expect(r.body).toEqual({ data: { ready: false } });
  } finally {
    probe.mockRestore();
  }
});
it('assigns server correlation IDs, disables private caching and avoids client-supplied log content', async () => {
  const log = vi.spyOn(console, 'info').mockImplementation(() => {});
  try {
    const res = await request(app)
      .get('/api/v1/users?q=private-query')
      .set('X-Request-ID', 'external-marker')
      .set('Authorization', 'Bearer ' + token);
    expect(res.status).toBe(403);
    expect(res.headers['x-request-id']).toMatch(/^[a-f0-9-]{36}$/);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['content-security-policy']).toContain(
      "script-src 'self'",
    );
    const line = log.mock.calls.flat().join(' ');
    expect(line).toContain(res.headers['x-request-id']);
    for (const secret of [token, 'private-query', 'external-marker'])
      expect(line.includes(secret)).toBe(false);
  } finally {
    log.mockRestore();
  }
});
it('allows credentialed CORS only for the canonical browser origin', async () => {
  for (const origin of [auth.origin, 'https://other.invalid']) {
    const res = await request(app)
      .options('/api/v1/products')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'GET');
    expect(res.headers['access-control-allow-origin']).toBe(auth.origin);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  }
});
it('rejects oversized JSON and unsupported request media types', async () => {
  expect(
    (
      await request(app)
        .post('/api/v1/auth/login')
        .type('json')
        .send({ name: 'x'.repeat(17000) })
    ).status,
  ).toBe(413);
  expect(
    (await request(app).post('/api/v1/auth/login').type('text').send('example'))
      .status,
  ).toBe(415);
});
it('rejects invalid token signing key and an unexpected signing algorithm', async () => {
  for (const [key, algorithm] of [
    [randomBytes(32), 'HS256'],
    [auth.secret, 'HS384'],
  ]) {
    const t = jwt.sign({ sub: randomUUID(), sid: randomUUID() }, key, {
      algorithm,
      issuer: 'stockflow',
      audience: 'stockflow-api',
      expiresIn: 60,
    });
    expect(() => verifyAccess(t)).toThrow('UNAUTHENTICATED');
  }
});
it('treats search punctuation literally, rejects invalid sort criteria and returns exact empty valuation', async () => {
  const r = await request(app)
    .get('/api/v1/reports/valuation')
    .query({ q: "O'Brien_100%" })
    .set('Authorization', 'Bearer ' + token);
  expect(r.body.summary).toEqual({ total: 0, valuation: '0.00' });
  expect(r.body.data).toEqual([]);
  expect(
    (
      await request(app)
        .get('/api/v1/reports/valuation?sortBy=unknown')
        .set('Authorization', 'Bearer ' + token)
    ).status,
  ).toBe(400);
});
it('rejects insecure production startup inputs without connecting to a database', () => {
  const url = 'postgresql://localhost/warehouse';
  const env = {
    ...process.env,
    NODE_ENV: 'production',
    DEMO_PASSWORD: '',
    DATABASE_URL: url,
    APP_ORIGIN: 'https://workspace.example',
    JWT_SECRET: randomBytes(32).toString('hex'),
  };
  const code =
    "import './src/config/auth.js';import {databaseUrl} from './src/config/environment.js';databaseUrl()";
  for (const [patch, status] of [
    [{}, 0],
    [{ JWT_SECRET: '' }, 1],
    [{ JWT_SECRET: '0'.repeat(64) }, 1],
    [{ APP_ORIGIN: 'http://workspace.example' }, 1],
    [{ DATABASE_URL: url.replace('warehouse', 'stockflow_dev') }, 1],
    [{ DEMO_PASSWORD: 'example' }, 1],
  ]) {
    const child = spawnSync(
      process.execPath,
      ['--input-type=module', '-e', code],
      { env: { ...env, ...patch }, stdio: 'ignore' },
    );
    expect(child.status).toBe(status);
  }
});
