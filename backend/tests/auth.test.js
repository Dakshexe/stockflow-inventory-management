import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import express from 'express';
import request from 'supertest';
import { beforeAll, afterAll, it, expect } from 'vitest';
import { createApp } from '../src/app.js';
import { authenticate, authorize } from '../src/middleware/auth.js';
import { db } from '../src/config/database.js';
import {
  databaseUrl,
  requireLocalDatabase,
} from '../src/config/environment.js';
import { auth } from '../src/config/auth.js';
import { digest } from '../src/utils/security.js';
if (process.env.NODE_ENV !== 'test') throw Error('Use the test runner');
requireLocalDatabase(databaseUrl(), 'test');
const app = createApp(500),
  base = '/api/v1/auth/',
  password = randomUUID(),
  suffix = randomUUID() + '@example.test';
const email = 'viewer-' + suffix,
  body = { email, password, name: 'Test Reader' };
const post = (path, target = app) =>
  request(target)
    .post(base + path)
    .set('Origin', auth.origin)
    .set('X-StockFlow-Request', '1');
const login = (address = email) =>
  post('login').send({ email: address, password });
const cookie = (r) => r.headers['set-cookie'][0].split(';')[0];
const me = (token) =>
  request(app)
    .get(base + 'me')
    .set('Authorization', 'Bearer ' + token);
beforeAll(async () => {
  expect((await db.$queryRaw`SELECT current_database() AS name`)[0].name).toBe(
    'stockflow_test',
  );
  expect((await post('register').send(body)).status).toBe(201);
});
afterAll(async () => {
  const users = await db.user.findMany({
    where: { email: { endsWith: suffix } },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  await db.$transaction([
    db.refreshToken.deleteMany({ where: { userId: { in: ids } } }),
    db.auditLog.deleteMany({ where: { actorId: { in: ids } } }),
    db.user.deleteMany({ where: { id: { in: ids } } }),
  ]);
  await db.$disconnect();
});
it('normalizes email, hashes the password, and resolves concurrent duplicates through uniqueness', async () => {
  const email = 'registration-' + suffix;
  const results = await Promise.all([
    post('register').send({ ...body, email }),
    post('register').send({ ...body, email: email.toUpperCase() }),
  ]);
  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  const data = results.find((r) => r.status === 201).body.data;
  expect(Object.keys(data).sort()).toEqual(['email', 'id', 'name', 'role']);
  expect(data.role).toBe('VIEWER');
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  expect(await bcrypt.compare(password, user.passwordHash)).toBe(true);
});
it.each([
  { role: 'ADMIN' },
  { role: 'MANAGER' },
  { email: 'invalid' },
  { password: 'short' },
  { password: '界'.repeat(30) },
])('rejects invalid public fields %#', async (fields) => {
  expect((await post('register').send({ ...body, ...fields })).status).toBe(
    400,
  );
});
it('returns identical failures for incorrect password and absent account', async () => {
  const a = await post('login').send({ email, password: 'wrong' }),
    b = await login('none-' + suffix);
  expect(a.status).toBe(401);
  expect(b.status).toBe(401);
  expect(a.body).toEqual(b.body);
});
it('checks missing, malformed and expired access tokens', async () => {
  const { sub, sid } = jwt.verify(
    (await login()).body.data.accessToken,
    auth.secret,
  );
  expect((await request(app).get(base + 'me')).status).toBe(401);
  for (const token of [
    '',
    'broken',
    jwt.sign({ sub, sid }, auth.secret, {
      issuer: 'stockflow',
      audience: 'stockflow-api',
      expiresIn: -1,
    }),
  ])
    expect((await me(token)).status).toBe(401);
});
it('uses an HttpOnly refresh cookie, persists a digest, and exposes only public identity', async () => {
  const r = await login();
  expect(r.status).toBe(200);
  expect(Object.keys(r.body.data)).toEqual(['accessToken']);
  expect(r.headers['set-cookie'][0]).toContain('HttpOnly');
  expect(r.headers['set-cookie'][0]).toContain('Path=/api/v1/auth');
  const raw = cookie(r).split('=')[1];
  expect(
    await db.refreshToken.findUnique({ where: { digest: digest(raw) } }),
  ).toBeTruthy();
  const m = await me(r.body.data.accessToken);
  expect(m.status).toBe(200);
  expect(Object.keys(m.body.data).sort()).toEqual([
    'email',
    'id',
    'name',
    'role',
  ]);
});
it('rotates once under contention and commits family revocation on replay', async () => {
  const old = cookie(await login());
  const results = await Promise.all(
    [1, 2].map(() => post('refresh').set('Cookie', old)),
  );
  expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
  const winner = results.find((r) => r.status === 200);
  expect(cookie(winner)).not.toBe(old);
  expect((await me(winner.body.data.accessToken)).status).toBe(401);
  expect((await post('refresh').set('Cookie', cookie(winner))).status).toBe(
    401,
  );
});
it('rejects an expired refresh token', async () => {
  const old = cookie(await login());
  await db.refreshToken.update({
    where: { digest: digest(old.split('=')[1]) },
    data: {
      issuedAt: new Date(Date.now() - 60000),
      expiresAt: new Date(Date.now() - 1000),
    },
  });
  expect((await post('refresh').set('Cookie', old)).status).toBe(401);
});
it('clears and revokes the rotated session at logout', async () => {
  const rotated = await post('refresh').set('Cookie', cookie(await login()));
  expect(rotated.status).toBe(200);
  expect((await me(rotated.body.data.accessToken)).status).toBe(200);
  const r = await post('logout').set('Cookie', cookie(rotated));
  expect(r.status).toBe(204);
  expect(r.headers['set-cookie'][0]).toContain('1970');
  expect((await me(rotated.body.data.accessToken)).status).toBe(401);
  expect((await post('refresh').set('Cookie', cookie(rotated))).status).toBe(
    401,
  );
});
it('requires exact origin and header before unsafe calls', async () => {
  for (const req of [
    request(app)
      .post(base + 'refresh')
      .set('Origin', auth.origin),
    post('refresh').set('Origin', 'https://untrusted.example'),
  ])
    expect((await req).status).toBe(403);
});
it('limits repeated authentication requests', async () => {
  const limited = createApp(1);
  await post('refresh', limited);
  expect((await post('refresh', limited)).status).toBe(429);
});
it('applies current permissions, demotion and deactivation to one bearer', async () => {
  const probe = express();
  probe.get(
    '/:permission',
    authenticate,
    (req, res, next) => authorize(req.params.permission)(req, res, next),
    (req, res) => res.sendStatus(204),
  );
  probe.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    res.sendStatus(err.status);
  });
  const access = (await login()).body.data.accessToken;
  for (const [role, allowed] of Object.entries({
    ADMIN: ['read', 'catalog', 'stock', 'users', 'roles', 'audit'],
    MANAGER: ['read', 'catalog', 'stock'],
    VIEWER: ['read'],
  })) {
    await db.user.update({ where: { email }, data: { role } });
    for (const p of ['read', 'catalog', 'stock', 'users', 'roles', 'audit'])
      expect(
        (
          await request(probe)
            .get('/' + p)
            .set('Authorization', 'Bearer ' + access)
        ).status,
      ).toBe(allowed.includes(p) ? 204 : 403);
  }
  await db.user.update({ where: { email }, data: { active: false } });
  expect((await me(access)).status).toBe(401);
  expect((await login()).status).toBe(401);
});
