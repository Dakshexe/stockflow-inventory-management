# Source walkthrough

[Study index](START_HERE.md) · [Master guide](MASTER_STUDY_GUIDE.md) · [Questions](INTERVIEW_QA.md) · [Source tour](CODE_WALKTHROUGH.md) · [Request traces](REQUEST_FLOWS.md) · [Practice](PRACTICE_EXERCISES.md) · [Schedule](STUDY_PLAN.md) · [Demo](DEMO_SCRIPT.md) · [Résumé](RESUME.md) · [Quick reference](PROJECT_REFERENCE.md)

Read each feature together with [inputs, outputs, failure paths and tests](REQUEST_FLOWS.md). Auth links Auth and Shell to /auth and auth.test.js. Catalog links Catalog to /products, /categories and /suppliers with catalog.test.js. Stock links Movements to /stock with stock.test.js. Insights connects Dashboard, Reports and Administration to insights.test.js. For browser behavior compare frontend/tests/workspace.test.jsx, reliability.test.jsx, client.test.js and insights.test.jsx.

## Read three boundaries

[backend/src/controllers/auth.js](../backend/src/controllers/auth.js)

```js
function respond(res, session) {
  res.cookie('stockflow_refresh', session.refresh, {
    ...cookie,
    expires: session.expiresAt,
  });
  res.json({ data: { accessToken: session.accessToken } });
}
export const register = async (req, res) =>
  res.status(201).json({ data: await service.register(req.body) });
```

respond receives an Express response and session. cookie schedules a browser header, spread reuses security attributes and expires limits lifetime. json returns only the access credential. register instead awaits the service before sending a public record.

[backend/src/repositories/stock.js](../backend/src/repositories/stock.js)

```js
export async function priorRequest(tx, id) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 5))`;
  return tx.stockMovement.findUnique({ where: { id }, select });
}
```

priorRequest accepts the transaction and derived movement ID. Await holds the caller until the logical lock is available. findUnique then returns the previous movement or null. Holding the same transaction through insertion closes the race.

[backend/src/routes/insights.js](../backend/src/routes/insights.js)

```js
export function csv(kind, rows) {
  const columns =
    kind === 'movements'
      ? movementCols
      : kind === 'valuation'
        ? { ...productCols, ...moneyCols }
        : productCols;
  const quote = (v) => '"' + String(v).replaceAll('"', '""') + '"';
  function cell(key, v) {
    if (v instanceof Date) return v.toISOString();
    if (typeof v === 'number' || Object.hasOwn(moneyCols, key))
      return String(v);
    const s = String(v ?? '');
    return quote(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(s) ? "'" + s : s);
  }
  return (
```

Choose columns by report. Spread adds monetary columns only to valuation. quote doubles internal quotes and encloses the cell. Inspect cell separately because escaping delimiters alone cannot prevent formulas.

## Read a failure before a success

[backend/src/services/auth.js](../backend/src/services/auth.js)

```js
export async function changeSession(raw, logout = false) {
  const result =
    raw &&
    (await db.$transaction(
      async (tx) => {
        const token = await lockedToken(tx, digest(raw));
        if (!token) return null;
        const { familyId, userId, expiresAt } = token;
        if (logout || token.revokedAt || !token.user.active) {
          await tx.refreshToken.updateMany({
            where: { familyId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
          await audit(tx, logout ? 'LOGOUT' : 'REFRESH_DENIED', userId);
          return null;
        }
```

The raw cookie enters changeSession. A missing value skips the transaction. lockedToken looks up its digest with synchronization. An unknown token yields no session. A revoked token triggers a family-wide update, followed by an audit. Returning null lets those writes commit. Throwing the 401 inside this callback would undo the revocation. Find the actual rejection after the callback. Compare auth.test.js with the browser recovery checks in client.test.js.

[frontend/src/api/client.js](../frontend/src/api/client.js)

```js
if (flight) return flight;
    const e = epoch,
      rev = revision();
    const valid = () => epoch === e && revision() === rev;
    const current = lock(async () => {
      if (!valid()) throw new ApiError(401, 'INVALID_SESSION');
      const r = await send('/auth/refresh', { method: 'POST' });
      if (!valid()) throw new ApiError(401, 'INVALID_SESSION');
      owner = revision();
      token = r.data.accessToken;
      return token;
    });
    flight = current;
    try {
      return await current;
    } catch (err) {
      if (valid()) reset();
      throw err;
    } finally {
```

The caller captures its session generation and revision. The callback checks both before and after the network await. Logout during the gap disqualifies that response. Only a valid result can update the closure token. The shared promise prevents simultaneous refresh calls in this tab. The finally block releases only the matching promise.

## Where a change crosses files

| Entry                                                                             | Input → result and side effects                                                                                                         | Failure to check                                                    | Evidence                                               |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------ |
| config/auth.js → server.js → app.js                                               | Environment → validated origin and TTLs, database connection and listening socket. Stop signals initiate drain with a ten-second cutoff | Invalid production key or demo-seeded release prevents startup      | readiness.test.js and release rehearsal                |
| middleware/auth.js → services/auth.js → repositories/auth.js                      | Bearer → public identity and family. Login writes session and audit. Authorization gates routes                                         | Inactive caller or invalid family loses access                      | auth.test.js                                           |
| routes/App.jsx → context/session.jsx → api/client.js                              | URL and stored revision → identity, routed screen and credentialed requests                                                             | Session reset must clear sensitive cache                            | client.test.js and reliability.test.jsx                |
| pages/Catalog.jsx → hooks/data.js → services/catalog.js → repositories/catalog.js | Kind and form fields → mutate, lockRow, save and auditMutation. Lists use page filters and counts                                       | Parent archived while assigning or SKU collision                    | catalog.test.js and workspace.test.jsx                 |
| pages/Movements.jsx → services/stock.js → repositories/stock.js                   | StockForm intent → changeStock and append. Response describes original movement                                                         | Rollback on movement or audit failure, stale count or changed retry | stock.test.js                                          |
| pages/Dashboard.jsx → repositories/analytics.js                                   | Range → useInsights and dashboardSnapshot. Cache current and dated panels together                                                      | Reject invalid ranges                                               | Both insights suites                                   |
| pages/Reports.jsx → routes/insights.js                                            | Filters → reportSource and report. Export invokes csv and browser download                                                              | EXPORT_LIMIT requires narrower selection                            | Both insights suites                                   |
| pages/Administration.jsx → repositories/administration.js                         | User ID and role or status → updateAccount, revocation and audit                                                                        | Actor demoted while waiting                                         | backend/tests/insights.test.js                         |
| prisma/seed.js → demo-data.js                                                     | Private development config → synthetic fixtures and opening ledger                                                                      | Preserve pre-existing sessions across reruns                        | database.test.js                                       |
| prisma/verify-ledger.sql                                                          | Movement rows → mismatch result set without writes                                                                                      | Nonempty result requires investigation                              | restore-check.js                                       |
| backend/Dockerfile → compose.prod.yml → backend/scripts/bootstrap.js              | Build migration image, apply committed SQL, separately provision initial user                                                           | Wrong target or failed migration blocks release                     | deploy/rehearse.js                                     |
| frontend/Dockerfile → deploy/nginx.conf                                           | Vite output → HTTPS files, SPA fallback and API forwarding                                                                              | Deep link should load SPA, API failure should stay an API response  | deploy/browser.js                                      |
| .github/workflows/ci.yml                                                          | Push, PR or dispatch → separate verification and packaging jobs                                                                         | Check artifact retention even after failure                         | Chapter 24 explains every line. Hosted run outstanding |

## Annotated source tree

Paths are relative to root. Names list declarations for navigation. Imports are literal module dependencies. Consumers are direct source imports only. Entry points, configuration, scripts and SQL can instead be loaded by tools. See [commands](PROJECT_REFERENCE.md) and master chapters 23–25 for deployment side effects.

### [.github/workflows/ci.yml](../.github/workflows/ci.yml)

Runs verification and package jobs for ci.

### [backend/Dockerfile](../backend/Dockerfile)

Builds Linux image stages for this workspace for Dockerfile.

### [backend/prisma.config.js](../backend/prisma.config.js)

Tooling or runtime configuration for prisma.

- Imports · `prisma/config`, `backend/src/config/environment.js`

### [backend/prisma/catalog.js](../backend/prisma/catalog.js)

Defines or verifies persistent state for catalog.

- Declarations · `catalog`, `suppliers`
- Imported by · `backend/prisma/demo-data.js`

### [backend/prisma/demo-data.js](../backend/prisma/demo-data.js)

Defines or verifies persistent state for demo-data.

- Declarations · `marker`, `recordSeedMovement`, `seedDemo`
- Imports · `bcrypt`, `zod`, `backend/src/config/database.js`, `backend/src/config/environment.js`, `backend/prisma/catalog.js`
- Imported by · `backend/prisma/seed.js`, `backend/tests/catalog.test.js`, `backend/tests/database.test.js`

### [backend/prisma/init-test-db.sql](../backend/prisma/init-test-db.sql)

Defines or verifies persistent state for init-test-db.

### [backend/prisma/migrations/202612140001_init/migration.sql](../backend/prisma/migrations/202612140001_init/migration.sql)

Tooling or runtime configuration for migration.

### [backend/prisma/schema.prisma](../backend/prisma/schema.prisma)

Defines or verifies persistent state for schema.

### [backend/prisma/seed.js](../backend/prisma/seed.js)

Writes synthetic development fixtures for seed.

- Imports · `backend/src/config/database.js`, `backend/prisma/demo-data.js`

### [backend/prisma/verify-ledger.sql](../backend/prisma/verify-ledger.sql)

Returns mismatches between movements and balances for verify-ledger.

### [backend/scripts/bootstrap.js](../backend/scripts/bootstrap.js)

Provisions first administrator for bootstrap.

- Imports · `node:fs`, `bcrypt`, `backend/src/config/database.js`, `backend/src/validators/auth.js`

### [backend/scripts/check-local.js](../backend/scripts/check-local.js)

Operator or verification entry point for check-local.

- Imports · `backend/src/config/environment.js`

### [backend/scripts/local-env.js](../backend/scripts/local-env.js)

Operator or verification entry point for local-env.

- Declarations · `password`, `demoPassword`, `address`, `values`
- Imports · `node:crypto`, `node:fs`

### [backend/scripts/performance.js](../backend/scripts/performance.js)

Operator or verification entry point for performance.

- Imports · `node:events`, `node:perf_hooks`, `node:os`, `backend/src/config/environment.js`, `backend/src/config/database.js`, `backend/src/app.js`, `backend/src/services/auth.js`, `backend/src/utils/security.js`, `backend/generated/prisma/client.ts`

### [backend/scripts/test-database.js](../backend/scripts/test-database.js)

Operator or verification entry point for test-database.

- Declarations · `url`, `require`, `cwd`, `binary`, `commands`
- Imports · `node:child_process`, `node:module`, `node:path`, `node:url`, `backend/src/config/environment.js`

### [backend/src/app.js](../backend/src/app.js)

Creates middleware pipeline and redacted errors for app.

- Declarations · `spec`, `createApp`
- Imports · `express`, `helmet`, `cors`, `cookie-parser`, `backend/src/config/auth.js`, `backend/src/routes/auth.js`, `backend/src/routes/catalog.js`, `backend/src/routes/stock.js`, `backend/src/routes/insights.js`, `backend/src/config/database.js`, `node:fs`, `node:crypto`
- Imported by · `backend/scripts/performance.js`, `backend/src/server.js`, `backend/tests/auth.test.js`, `backend/tests/catalog.test.js`, `backend/tests/insights.test.js`, `backend/tests/readiness.test.js`, `backend/tests/stock.test.js`, `frontend/scripts/browser-smoke.js`

### [backend/src/config/auth.js](../backend/src/config/auth.js)

Loads runtime dependencies or rejects unsafe configuration for auth.

- Declarations · `mode`, `production`, `dev`, `auth`
- Imports · `backend/src/config/environment.js`, `node:crypto`, `zod`
- Imported by · `backend/src/app.js`, `backend/src/controllers/auth.js`, `backend/src/routes/auth.js`, `backend/src/server.js`, `backend/src/services/auth.js`, `backend/src/utils/security.js`, `backend/tests/auth.test.js`, `backend/tests/catalog.test.js`, `backend/tests/insights.test.js`, `backend/tests/readiness.test.js`, `backend/tests/stock.test.js`

### [backend/src/config/database.js](../backend/src/config/database.js)

Loads runtime dependencies or rejects unsafe configuration for database.

- Declarations · `adapter`, `db`
- Imports · `@prisma/adapter-pg`, `backend/generated/prisma/client.ts`, `backend/src/config/environment.js`
- Imported by · `backend/prisma/demo-data.js`, `backend/prisma/seed.js`, `backend/scripts/bootstrap.js`, `backend/scripts/performance.js`, `backend/src/app.js`, `backend/src/middleware/auth.js`, `backend/src/repositories/administration.js`, `backend/src/repositories/analytics.js`, `backend/src/repositories/catalog.js`, `backend/src/repositories/stock.js`, `backend/src/server.js`, `backend/src/services/auth.js`, `backend/src/services/catalog.js`, `backend/src/services/stock.js`, `backend/tests/auth.test.js`, `backend/tests/catalog.test.js`, `backend/tests/database.test.js`, `backend/tests/insights.test.js`, `backend/tests/readiness.test.js`, `backend/tests/stock.test.js`, `frontend/scripts/browser-smoke.js`

### [backend/src/config/environment.js](../backend/src/config/environment.js)

Loads runtime dependencies or rejects unsafe configuration for environment.

- Declarations · `localFile`, `databaseUrl`, `requireLocalDatabase`
- Imports · `node:fs`, `node:process`, `node:url`, `zod`
- Imported by · `backend/prisma.config.js`, `backend/prisma/demo-data.js`, `backend/scripts/check-local.js`, `backend/scripts/performance.js`, `backend/scripts/test-database.js`, `backend/src/config/auth.js`, `backend/src/config/database.js`, `backend/tests/auth.test.js`, `backend/tests/catalog.test.js`, `backend/tests/database.test.js`, `backend/tests/insights.test.js`, `backend/tests/readiness.test.js`, `backend/tests/stock.test.js`, `frontend/scripts/browser-smoke.js`

### [backend/src/controllers/auth.js](../backend/src/controllers/auth.js)

Translates HTTP input into service calls and status codes for auth.

- Declarations · `cookie`, `respond`, `register`, `login`, `refresh`, `logout`, `me`
- Imports · `backend/src/services/auth.js`, `backend/src/config/auth.js`
- Imported by · `backend/src/routes/auth.js`

### [backend/src/controllers/catalog.js](../backend/src/controllers/catalog.js)

Translates HTTP input into service calls and status codes for catalog.

- Declarations · `parse`, `catalogController`
- Imports · `backend/src/services/catalog.js`, `backend/src/validators/catalog.js`, `backend/src/utils/security.js`
- Imported by · `backend/src/routes/catalog.js`

### [backend/src/controllers/stock.js](../backend/src/controllers/stock.js)

Translates HTTP input into service calls and status codes for stock.

- Declarations · `parse`, `change`, `list`, `get`
- Imports · `backend/src/validators/stock.js`, `backend/src/utils/security.js`, `backend/src/services/stock.js`, `backend/src/repositories/stock.js`
- Imported by · `backend/src/routes/stock.js`

### [backend/src/middleware/auth.js](../backend/src/middleware/auth.js)

Attaches identity or denies the request for auth.

- Declarations · `validate`, `authenticate`, `permissions`, `authorize`
- Imports · `backend/src/config/database.js`, `backend/src/utils/security.js`, `backend/src/repositories/auth.js`
- Imported by · `backend/src/routes/auth.js`, `backend/src/routes/catalog.js`, `backend/src/routes/insights.js`, `backend/src/routes/stock.js`, `backend/tests/auth.test.js`

### [backend/src/repositories/administration.js](../backend/src/repositories/administration.js)

Queries storage and projects records for administration.

- Declarations · `userFields`, `auditFields`, `safeMetadata`, `directory`, `adminDetail`, `updateAccount`
- Imports · `backend/src/config/database.js`, `backend/src/utils/security.js`, `backend/src/repositories/auth.js`, `backend/src/validators/insights.js`
- Imported by · `backend/src/routes/insights.js`

### [backend/src/repositories/analytics.js](../backend/src/repositories/analytics.js)

Queries storage and projects records for analytics.

- Declarations · `snapshot`, `movementSource`, `movementColumns`, `dashboard`, `dashboardSnapshot`, `exportLimit`, `reportSource`, `report`
- Imports · `backend/generated/prisma/client.ts`, `backend/src/config/database.js`, `backend/src/utils/security.js`, `backend/src/validators/insights.js`
- Imported by · `backend/src/routes/insights.js`, `backend/tests/insights.test.js`

### [backend/src/repositories/auth.js](../backend/src/repositories/auth.js)

Queries storage and projects records for auth.

- Declarations · `publicFields`, `audit`, `lockedToken`
- Imported by · `backend/src/middleware/auth.js`, `backend/src/repositories/administration.js`, `backend/src/services/auth.js`

### [backend/src/repositories/catalog.js](../backend/src/repositories/catalog.js)

Queries storage and projects records for catalog.

- Declarations · `common`, `label`, `count`, `selects`, `tables`, `entityNames`, `lockRow`, `find`, `list`, `save`, `activeReferences`, `auditMutation`
- Imports · `backend/generated/prisma/client.ts`, `backend/src/config/database.js`
- Imported by · `backend/src/services/catalog.js`, `backend/src/services/stock.js`

### [backend/src/repositories/stock.js](../backend/src/repositories/stock.js)

Queries storage and projects records for stock.

- Declarations · `select`, `historySelect`, `detail`, `history`, `priorRequest`, `append`
- Imports · `backend/src/config/database.js`
- Imported by · `backend/src/controllers/stock.js`, `backend/src/services/stock.js`

### [backend/src/routes/auth.js](../backend/src/routes/auth.js)

Maps paths to handlers and gates for auth.

- Declarations · `authRouter`
- Imports · `express`, `express-rate-limit`, `backend/src/config/auth.js`, `backend/src/utils/security.js`, `backend/src/middleware/auth.js`, `backend/src/validators/auth.js`, `backend/src/controllers/auth.js`
- Imported by · `backend/src/app.js`

### [backend/src/routes/catalog.js](../backend/src/routes/catalog.js)

Maps paths to handlers and gates for catalog.

- Declarations · `catalogRouter`
- Imports · `express`, `backend/src/middleware/auth.js`, `backend/src/validators/catalog.js`, `backend/src/controllers/catalog.js`
- Imported by · `backend/src/app.js`

### [backend/src/routes/insights.js](../backend/src/routes/insights.js)

Maps paths to handlers and gates for insights.

- Declarations · `productCols`, `moneyCols`, `movementCols`, `csv`, `insights`
- Imports · `express`, `zod`, `backend/src/middleware/auth.js`, `backend/src/validators/insights.js`, `backend/src/repositories/analytics.js`, `backend/src/repositories/administration.js`
- Imported by · `backend/src/app.js`, `backend/tests/insights.test.js`

### [backend/src/routes/stock.js](../backend/src/routes/stock.js)

Maps paths to handlers and gates for stock.

- Declarations · `stockRouter`
- Imports · `express`, `backend/src/middleware/auth.js`, `backend/src/validators/stock.js`, `backend/src/controllers/stock.js`
- Imported by · `backend/src/app.js`

### [backend/src/server.js](../backend/src/server.js)

Starts listener and drains on signals for server.

- Declarations · `server`, `shutdown`
- Imports · `backend/src/app.js`, `backend/src/config/auth.js`, `backend/src/config/database.js`, `node:timers`

### [backend/src/services/auth.js](../backend/src/services/auth.js)

Coordinates domain decisions and propagates conflicts for auth.

- Declarations · `dummy`, `register`, `issue`, `login`, `changeSession`
- Imports · `node:crypto`, `bcrypt`, `backend/src/config/database.js`, `backend/src/config/auth.js`, `backend/src/utils/security.js`, `backend/src/repositories/auth.js`
- Imported by · `backend/scripts/performance.js`, `backend/src/controllers/auth.js`

### [backend/src/services/catalog.js](../backend/src/services/catalog.js)

Coordinates domain decisions and propagates conflicts for catalog.

- Declarations · `get`, `list`, `mutate`
- Imports · `backend/src/config/database.js`, `backend/src/utils/security.js`, `backend/src/repositories/catalog.js`
- Imported by · `backend/src/controllers/catalog.js`, `backend/tests/catalog.test.js`

### [backend/src/services/stock.js](../backend/src/services/stock.js)

Coordinates domain decisions and propagates conflicts for stock.

- Declarations · `requestId`, `sameRequest`, `changeStock`
- Imports · `node:crypto`, `backend/src/config/database.js`, `backend/src/repositories/catalog.js`, `backend/src/repositories/stock.js`, `backend/src/utils/security.js`, `backend/src/validators/stock.js`
- Imported by · `backend/src/controllers/stock.js`

### [backend/src/utils/security.js](../backend/src/utils/security.js)

Shared transformations for security.

- Declarations · `fault`, `opaque`, `digest`, `options`, `signAccess`, `verifyAccess`
- Imports · `node:crypto`, `jsonwebtoken`, `zod`, `backend/src/config/auth.js`
- Imported by · `backend/scripts/performance.js`, `backend/src/controllers/catalog.js`, `backend/src/controllers/stock.js`, `backend/src/middleware/auth.js`, `backend/src/repositories/administration.js`, `backend/src/repositories/analytics.js`, `backend/src/routes/auth.js`, `backend/src/services/auth.js`, `backend/src/services/catalog.js`, `backend/src/services/stock.js`, `backend/src/validators/insights.js`, `backend/tests/auth.test.js`, `backend/tests/catalog.test.js`, `backend/tests/insights.test.js`, `backend/tests/readiness.test.js`, `backend/tests/stock.test.js`, `frontend/scripts/browser-insights.js`, `frontend/scripts/browser-smoke.js`

### [backend/src/validators/auth.js](../backend/src/validators/auth.js)

Rejects malformed input before domain work for auth.

- Declarations · `email`, `password`, `loginSchema`, `registerSchema`
- Imports · `zod`
- Imported by · `backend/scripts/bootstrap.js`, `backend/src/routes/auth.js`

### [backend/src/validators/catalog.js](../backend/src/validators/catalog.js)

Rejects malformed input before domain work for catalog.

- Declarations · `text`, `name`, `decimal`, `money`, `createSchemas`, `patchSchemas`, `integer`, `sortFields`, `listSchemas`, `idSchema`
- Imports · `zod`
- Imported by · `backend/src/controllers/catalog.js`, `backend/src/routes/catalog.js`

### [backend/src/validators/insights.js](../backend/src/validators/insights.js)

Rejects malformed input before domain work for insights.

- Declarations · `parse`, `uuid`, `role`, `reportKind`, `term`, `number`, `paging`, `days`, `ordered`, `dashboardQuery`, `reportQuery`, `auditQuery`, `userQuery`, `bounds`, `dashboardBounds`, `pageMeta`
- Imports · `zod`, `backend/src/utils/security.js`
- Imported by · `backend/src/repositories/administration.js`, `backend/src/repositories/analytics.js`, `backend/src/routes/insights.js`

### [backend/src/validators/stock.js](../backend/src/validators/stock.js)

Rejects malformed input before domain work for stock.

- Declarations · `maxQuantity`, `stockId`, `units`, `base`, `changeSchema`, `adjustSchema`, `pageNumber`, `instant`, `historySchema`
- Imports · `zod`
- Imported by · `backend/src/controllers/stock.js`, `backend/src/routes/stock.js`, `backend/src/services/stock.js`

### [backend/tests/auth.test.js](../backend/tests/auth.test.js)

Checks behavior against expected results for auth.

- Declarations · `app`, `email`, `post`, `login`, `cookie`, `me`
- Imports · `node:crypto`, `bcrypt`, `jsonwebtoken`, `express`, `supertest`, `vitest`, `backend/src/app.js`, `backend/src/middleware/auth.js`, `backend/src/config/database.js`, `backend/src/config/environment.js`, `backend/src/config/auth.js`, `backend/src/utils/security.js`

### [backend/tests/catalog.test.js](../backend/tests/catalog.test.js)

Checks behavior against expected results for catalog.

- Declarations · `app`, `supplierBody`, `api`, `product`
- Imports · `node:crypto`, `supertest`, `vitest`, `backend/src/app.js`, `backend/src/config/auth.js`, `backend/src/config/database.js`, `backend/src/config/environment.js`, `backend/prisma/demo-data.js`, `backend/src/services/catalog.js`, `backend/src/utils/security.js`

### [backend/tests/database.test.js](../backend/tests/database.test.js)

Checks behavior against expected results for database.

- Declarations · `pool`, `checks`
- Imports · `node:fs`, `node:crypto`, `pg`, `bcrypt`, `vitest`, `backend/src/config/database.js`, `backend/src/config/environment.js`, `backend/prisma/demo-data.js`, `frontend/src/utils/currency.js`

### [backend/tests/insights.test.js](../backend/tests/insights.test.js)

Checks behavior against expected results for insights.

- Declarations · `app`, `fetchGet`, `patch`, `login`, `tag`
- Imports · `vitest`, `supertest`, `node:crypto`, `node:timers/promises`, `pg`, `backend/src/config/database.js`, `backend/src/config/environment.js`, `backend/src/app.js`, `backend/src/config/auth.js`, `backend/src/routes/insights.js`, `backend/src/repositories/analytics.js`, `backend/src/utils/security.js`

### [backend/tests/readiness.test.js](../backend/tests/readiness.test.js)

Checks behavior against expected results for readiness.

- Declarations · `app`
- Imports · `vitest`, `supertest`, `jsonwebtoken`, `node:crypto`, `node:child_process`, `backend/src/config/database.js`, `backend/src/app.js`, `backend/src/config/auth.js`, `backend/src/config/environment.js`, `backend/src/utils/security.js`, `backend/tests/src/config/auth.js`, `backend/tests/src/config/environment.js`

### [backend/tests/stock.test.js](../backend/tests/stock.test.js)

Checks behavior against expected results for stock.

- Declarations · `pool`, `origin`, `ledger`, `product`, `post`, `body`, `count`, `get`, `balance`, `overlap`
- Imports · `node:crypto`, `node:fs`, `node:timers/promises`, `pg`, `supertest`, `vitest`, `backend/src/config/database.js`, `backend/src/config/environment.js`, `backend/src/config/auth.js`, `backend/src/utils/security.js`, `backend/src/app.js`

### [backend/vitest.config.js](../backend/vitest.config.js)

Tooling or runtime configuration for vitest.

- Imports · `vitest/config`

### [compose.prod.yml](../compose.prod.yml)

Tooling or runtime configuration for compose.

### [compose.yaml](../compose.yaml)

Tooling or runtime configuration for compose.

### [deploy/browser.js](../deploy/browser.js)

Verifies release in Chromium for browser.

- Declarations · `cert`, `pin`, `executablePath`, `browser`
- Imports · `node:assert/strict`, `node:fs`, `node:crypto`, `node:process`, `playwright-core`

### [deploy/init-local.js](../deploy/init-local.js)

Creates private local rehearsal configuration for init-local.

- Declarations · `key`
- Imports · `node:fs`, `node:crypto`, `node:child_process`

### [deploy/nginx.conf](../deploy/nginx.conf)

Terminates TLS, resolves static routes and proxies API for nginx.

### [deploy/rehearse.js](../deploy/rehearse.js)

Exercises release writes over HTTPS for rehearse.

- Declarations · `origin`, `compose`, `email`, `password`, `call`, `api`, `previous`, `tag`, `category`, `supplier`, `product`, `viewerEmail`, `admin`
- Imports · `node:assert/strict`, `node:https`, `node:fs`, `node:crypto`, `node:child_process`

### [deploy/restore-check.js](../deploy/restore-check.js)

Restores disposable database and compares source for restore-check.

- Declarations · `label`, `exec`, `query`, `tables`, `fingerprint`
- Imports · `node:assert/strict`, `node:child_process`, `node:crypto`, `node:fs`

### [eslint.config.js](../eslint.config.js)

Tooling or runtime configuration for eslint.

- Imports · `@eslint/js`, `globals`, `eslint/config`

### [frontend/Dockerfile](../frontend/Dockerfile)

Builds Linux image stages for this workspace for Dockerfile.

### [frontend/scripts/accessibility.js](../frontend/scripts/accessibility.js)

Operator or verification entry point for accessibility.

- Declarations · `findings`, `accessibilityCheck`, `verifyAccessibility`
- Imports · `axe-core`
- Imported by · `frontend/scripts/browser-insights.js`, `frontend/scripts/browser-smoke.js`

### [frontend/scripts/browser-insights.js](../frontend/scripts/browser-insights.js)

Operator or verification entry point for browser-insights.

- Declarations · `verifyInsights`
- Imports · `node:assert/strict`, `node:crypto`, `node:process`, `node:fs/promises`, `frontend/scripts/accessibility.js`, `backend/src/utils/security.js`
- Imported by · `frontend/scripts/browser-smoke.js`

### [frontend/scripts/browser-smoke.js](../frontend/scripts/browser-smoke.js)

Operator or verification entry point for browser-smoke.

- Declarations · `dist`, `output`, `express`, `gateway`, `origin`, `api`, `sku`
- Imports · `node:assert/strict`, `node:process`, `node:crypto`, `node:fs`, `node:url`, `node:module`, `node:http`, `playwright-core`, `frontend/scripts/accessibility.js`, `frontend/scripts/browser-insights.js`, `backend/src/config/environment.js`, `backend/src/config/database.js`, `backend/src/app.js`, `backend/src/utils/security.js`

### [frontend/src/api/auth.js](../frontend/src/api/auth.js)

Builds requests and surfaces failures for auth.

- Declarations · `authApi`
- Imports · `frontend/src/api/client.js`
- Imported by · `frontend/src/context/session.jsx`, `frontend/src/pages/Auth.jsx`, `frontend/tests/reliability.test.jsx`, `frontend/tests/workspace.test.jsx`

### [frontend/src/api/categories.js](../frontend/src/api/categories.js)

Builds requests and surfaces failures for categories.

- Declarations · `categories`
- Imports · `frontend/src/api/resource.js`
- Imported by · `frontend/src/hooks/data.js`

### [frontend/src/api/client.js](../frontend/src/api/client.js)

Fetch wrapper, credential recovery and request errors for client.

- Declarations · `base`, `messages`, `ApiError`, `transport`, `sessionClient`, `listeners`, `onSessionReset`, `session`, `api`
- Imported by · `frontend/src/api/auth.js`, `frontend/src/api/insights.js`, `frontend/src/api/resource.js`, `frontend/src/api/stock.js`, `frontend/src/context/session.jsx`, `frontend/src/pages/Movements.jsx`, `frontend/tests/client.test.js`, `frontend/tests/insights.test.jsx`, `frontend/tests/reliability.test.jsx`, `frontend/tests/workspace.test.jsx`

### [frontend/src/api/insights.js](../frontend/src/api/insights.js)

Builds requests and surfaces failures for insights.

- Declarations · `readInsights`, `downloadReport`, `editUser`
- Imports · `frontend/src/api/client.js`
- Imported by · `frontend/src/hooks/data.js`, `frontend/src/pages/Administration.jsx`, `frontend/src/pages/Reports.jsx`, `frontend/tests/insights.test.jsx`

### [frontend/src/api/products.js](../frontend/src/api/products.js)

Builds requests and surfaces failures for products.

- Declarations · `products`
- Imports · `frontend/src/api/resource.js`
- Imported by · `frontend/src/hooks/data.js`

### [frontend/src/api/resource.js](../frontend/src/api/resource.js)

Builds requests and surfaces failures for resource.

- Declarations · `resource`
- Imports · `frontend/src/api/client.js`
- Imported by · `frontend/src/api/categories.js`, `frontend/src/api/products.js`, `frontend/src/api/stock.js`, `frontend/src/api/suppliers.js`

### [frontend/src/api/stock.js](../frontend/src/api/stock.js)

Builds requests and surfaces failures for stock.

- Declarations · `ledger`, `stock`
- Imports · `frontend/src/api/client.js`, `frontend/src/api/resource.js`
- Imported by · `frontend/src/hooks/data.js`, `frontend/src/pages/Movements.jsx`, `frontend/tests/workspace.test.jsx`

### [frontend/src/api/suppliers.js](../frontend/src/api/suppliers.js)

Builds requests and surfaces failures for suppliers.

- Declarations · `suppliers`
- Imports · `frontend/src/api/resource.js`
- Imported by · `frontend/src/hooks/data.js`

### [frontend/src/components/RenderBoundary.jsx](../frontend/src/components/RenderBoundary.jsx)

Reusable presentation and interaction for RenderBoundary.

- Declarations · `RenderBoundary`
- Imports · `react`
- Imported by · `frontend/src/main.jsx`, `frontend/tests/reliability.test.jsx`

### [frontend/src/components/common.jsx](../frontend/src/components/common.jsx)

Reusable presentation and interaction for common.

- Declarations · `Brand`, `Warehouse`, `PageHead`, `Field`, `Badge`, `StockBadge`, `Problem`, `Loading`, `Empty`, `Modal`, `SearchBox`, `Pager`, `Picker`, `PickerRows`, `date`, `notify`, `Toasts`
- Imports · `react`, `@radix-ui/react-dialog`, `lucide-react`, `frontend/src/components/ui/button.jsx`, `frontend/src/hooks/data.js`
- Imported by · `frontend/src/pages/Administration.jsx`, `frontend/src/pages/Auth.jsx`, `frontend/src/pages/Catalog.jsx`, `frontend/src/pages/Dashboard.jsx`, `frontend/src/pages/InsightsCommon.jsx`, `frontend/src/pages/Movements.jsx`, `frontend/src/pages/Reports.jsx`, `frontend/src/pages/Shell.jsx`, `frontend/src/routes/App.jsx`

### [frontend/src/components/ui/button.jsx](../frontend/src/components/ui/button.jsx)

Reusable presentation and interaction for button.

- Declarations · `variants`, `Button`
- Imports · `@radix-ui/react-slot`, `class-variance-authority`, `frontend/src/utils/cn.js`
- Imported by · `frontend/src/components/common.jsx`, `frontend/src/pages/Administration.jsx`, `frontend/src/pages/Auth.jsx`, `frontend/src/pages/Catalog.jsx`, `frontend/src/pages/Movements.jsx`, `frontend/src/pages/Reports.jsx`, `frontend/src/pages/Shell.jsx`

### [frontend/src/context/session.jsx](../frontend/src/context/session.jsx)

Owns identity across renders for session.

- Declarations · `Context`, `useAuth`, `SessionProvider`
- Imports · `react`, `frontend/src/api/auth.js`, `frontend/src/api/client.js`, `frontend/src/hooks/data.js`
- Imported by · `frontend/src/main.jsx`, `frontend/src/pages/Administration.jsx`, `frontend/src/pages/Auth.jsx`, `frontend/src/pages/Catalog.jsx`, `frontend/src/pages/Dashboard.jsx`, `frontend/src/pages/Movements.jsx`, `frontend/src/pages/Shell.jsx`, `frontend/tests/reliability.test.jsx`

### [frontend/src/hooks/data.js](../frontend/src/hooks/data.js)

Binds query or URL state to components for data.

- Declarations · `useInsights`, `services`, `keys`, `client`, `useList`, `useDetail`, `invalidate`
- Imports · `@tanstack/react-query`, `frontend/src/api/products.js`, `frontend/src/api/categories.js`, `frontend/src/api/suppliers.js`, `frontend/src/api/stock.js`, `frontend/src/api/insights.js`
- Imported by · `frontend/src/components/common.jsx`, `frontend/src/context/session.jsx`, `frontend/src/main.jsx`, `frontend/src/pages/Administration.jsx`, `frontend/src/pages/Catalog.jsx`, `frontend/src/pages/Dashboard.jsx`, `frontend/src/pages/Movements.jsx`, `frontend/src/pages/Reports.jsx`, `frontend/tests/insights.test.jsx`, `frontend/tests/reliability.test.jsx`, `frontend/tests/workspace.test.jsx`

### [frontend/src/hooks/filters.js](../frontend/src/hooks/filters.js)

Binds query or URL state to components for filters.

- Declarations · `useFilters`
- Imports · `react`, `react-router-dom`
- Imported by · `frontend/src/pages/Administration.jsx`, `frontend/src/pages/Catalog.jsx`, `frontend/src/pages/Movements.jsx`, `frontend/src/pages/Reports.jsx`

### [frontend/src/main.jsx](../frontend/src/main.jsx)

Mounts React providers and router for main.

- Imports · `react-dom/client`, `react-router-dom`, `@tanstack/react-query`, `frontend/src/hooks/data.js`, `frontend/src/context/session.jsx`, `frontend/src/routes/App.jsx`, `frontend/src/styles.css`, `frontend/src/components/RenderBoundary.jsx`

### [frontend/src/pages/Administration.jsx](../frontend/src/pages/Administration.jsx)

Renders route state and handles interactions for Administration.

- Declarations · `roles`, `activeLabel`, `Administration`, `Facts`, `AuditDetail`, `UserDetail`
- Imports · `react`, `@tanstack/react-query`, `react-router-dom`, `frontend/src/context/session.jsx`, `frontend/src/hooks/data.js`, `frontend/src/hooks/filters.js`, `frontend/src/api/insights.js`, `frontend/src/components/common.jsx`, `frontend/src/components/ui/button.jsx`, `frontend/src/pages/InsightsCommon.jsx`
- Imported by · `frontend/src/routes/App.jsx`, `frontend/tests/insights.test.jsx`

### [frontend/src/pages/Auth.jsx](../frontend/src/pages/Auth.jsx)

Renders route state and handles interactions for Auth.

- Declarations · `AuthPage`
- Imports · `react`, `react-router-dom`, `react-hook-form`, `@hookform/resolvers/zod`, `zod`, `lucide-react`, `frontend/src/components/common.jsx`, `frontend/src/components/ui/button.jsx`, `frontend/src/context/session.jsx`, `frontend/src/api/auth.js`
- Imported by · `frontend/src/routes/App.jsx`, `frontend/tests/workspace.test.jsx`

### [frontend/src/pages/Catalog.jsx](../frontend/src/pages/Catalog.jsx)

Renders route state and handles interactions for Catalog.

- Declarations · `names`, `labels`, `t`, `fields`, `Editor`, `ArchiveDialog`, `Filter`, `Catalog`, `Facts`, `ProductDetail`
- Imports · `react`, `react-router-dom`, `@tanstack/react-query`, `react-hook-form`, `@hookform/resolvers/zod`, `zod`, `lucide-react`, `frontend/src/hooks/data.js`, `frontend/src/hooks/filters.js`, `frontend/src/context/session.jsx`, `frontend/src/components/ui/button.jsx`, `frontend/src/components/common.jsx`, `frontend/src/utils/currency.js`, `frontend/src/pages/Movements.jsx`
- Imported by · `frontend/src/pages/Movements.jsx`, `frontend/src/routes/App.jsx`, `frontend/tests/workspace.test.jsx`

### [frontend/src/pages/Dashboard.jsx](../frontend/src/pages/Dashboard.jsx)

Renders route state and handles interactions for Dashboard.

- Declarations · `series`, `tooltip`, `ChartCard`, `Dashboard`
- Imports · `react`, `react-router-dom`, `recharts`, `lucide-react`, `frontend/src/context/session.jsx`, `frontend/src/hooks/data.js`, `frontend/src/components/common.jsx`, `frontend/src/utils/currency.js`, `frontend/src/pages/InsightsCommon.jsx`
- Imported by · `frontend/src/routes/App.jsx`, `frontend/tests/insights.test.jsx`

### [frontend/src/pages/InsightsCommon.jsx](../frontend/src/pages/InsightsCommon.jsx)

Renders route state and handles interactions for InsightsCommon.

- Declarations · `Results`, `Grid`, `Choose`, `Dates`
- Imports · `frontend/src/components/common.jsx`
- Imported by · `frontend/src/pages/Administration.jsx`, `frontend/src/pages/Dashboard.jsx`, `frontend/src/pages/Reports.jsx`

### [frontend/src/pages/Movements.jsx](../frontend/src/pages/Movements.jsx)

Renders route state and handles interactions for Movements.

- Declarations · `labels`, `MovementBadge`, `signed`, `MovementTable`, `Movements`, `MovementDetail`, `StockPage`, `pendingStock`, `StockForm`
- Imports · `react`, `react-router-dom`, `react-hook-form`, `@hookform/resolvers/zod`, `zod`, `lucide-react`, `@tanstack/react-query`, `frontend/src/context/session.jsx`, `frontend/src/hooks/filters.js`, `frontend/src/hooks/data.js`, `frontend/src/api/stock.js`, `frontend/src/api/client.js`, `frontend/src/components/common.jsx`, `frontend/src/components/ui/button.jsx`, `frontend/src/pages/Catalog.jsx`
- Imported by · `frontend/src/pages/Catalog.jsx`, `frontend/src/routes/App.jsx`, `frontend/tests/workspace.test.jsx`

### [frontend/src/pages/Reports.jsx](../frontend/src/pages/Reports.jsx)

Renders route state and handles interactions for Reports.

- Declarations · `kinds`, `Reports`
- Imports · `react`, `react-router-dom`, `frontend/src/hooks/data.js`, `frontend/src/hooks/filters.js`, `frontend/src/api/insights.js`, `frontend/src/utils/currency.js`, `frontend/src/components/common.jsx`, `frontend/src/components/ui/button.jsx`, `frontend/src/pages/InsightsCommon.jsx`
- Imported by · `frontend/src/routes/App.jsx`, `frontend/tests/insights.test.jsx`

### [frontend/src/pages/Shell.jsx](../frontend/src/pages/Shell.jsx)

Renders route state and handles interactions for Shell.

- Declarations · `links`, `directoryLinks`, `themeToggle`, `Shell`, `WriteOnly`, `Overview`, `Account`, `AdminOnly`
- Imports · `react`, `react-router-dom`, `lucide-react`, `frontend/src/context/session.jsx`, `frontend/src/components/common.jsx`, `frontend/src/components/ui/button.jsx`
- Imported by · `frontend/src/routes/App.jsx`, `frontend/tests/insights.test.jsx`, `frontend/tests/workspace.test.jsx`

### [frontend/src/routes/App.jsx](../frontend/src/routes/App.jsx)

Maps paths to handlers and gates for App.

- Declarations · `AuthPage`, `Dashboard`, `Reports`, `Administration`, `Catalog`, `ProductDetail`, `Movements`, `MovementDetail`, `StockPage`, `App`
- Imports · `react-router-dom`, `react`, `frontend/src/pages/Auth.jsx`, `frontend/src/pages/Shell.jsx`, `frontend/src/pages/Shell.jsx`, `frontend/src/pages/Dashboard.jsx`, `frontend/src/pages/Reports.jsx`, `frontend/src/pages/Administration.jsx`, `frontend/src/pages/Catalog.jsx`, `frontend/src/pages/Catalog.jsx`, `frontend/src/pages/Movements.jsx`, `frontend/src/pages/Movements.jsx`, `frontend/src/pages/Movements.jsx`, `frontend/src/components/common.jsx`
- Imported by · `frontend/src/main.jsx`

### [frontend/src/styles.css](../frontend/src/styles.css)

Tooling or runtime configuration for styles.

- Imports · `tailwindcss`
- Imported by · `frontend/src/main.jsx`

### [frontend/src/utils/cn.js](../frontend/src/utils/cn.js)

Shared transformations for cn.

- Declarations · `cn`
- Imports · `clsx`, `tailwind-merge`
- Imported by · `frontend/src/components/ui/button.jsx`

### [frontend/src/utils/currency.js](../frontend/src/utils/currency.js)

Shared transformations for currency.

- Declarations · `displayCurrency`, `formatter`, `formatCurrency`
- Imported by · `backend/tests/database.test.js`, `frontend/src/pages/Catalog.jsx`, `frontend/src/pages/Dashboard.jsx`, `frontend/src/pages/Reports.jsx`

### [frontend/tests/client.test.js](../frontend/tests/client.test.js)

Checks behavior against expected results for client.

- Declarations · `denied`, `mutex`, `deferred`
- Imports · `vitest`, `frontend/src/api/client.js`

### [frontend/tests/insights.test.jsx](../frontend/tests/insights.test.jsx)

Checks behavior against expected results for insights.

- Declarations · `state`, `current`, `meta`, `account`, `show`
- Imports · `vitest`, `@testing-library/react`, `react-router-dom`, `@tanstack/react-query`, `frontend/src/pages/Dashboard.jsx`, `frontend/src/pages/Reports.jsx`, `frontend/src/pages/Administration.jsx`, `frontend/src/pages/Shell.jsx`, `frontend/src/hooks/data.js`, `frontend/src/api/insights.js`, `frontend/src/api/client.js`

### [frontend/tests/reliability.test.jsx](../frontend/tests/reliability.test.jsx)

Checks behavior against expected results for reliability.

- Imports · `vitest`, `@testing-library/react`, `frontend/src/components/RenderBoundary.jsx`, `frontend/src/api/client.js`, `frontend/src/context/session.jsx`, `frontend/src/hooks/data.js`, `frontend/src/api/auth.js`

### [frontend/tests/setup.js](../frontend/tests/setup.js)

Checks behavior against expected results for setup.

- Imports · `@testing-library/jest-dom/vitest`, `vitest`, `@testing-library/react`

### [frontend/tests/workspace.test.jsx](../frontend/tests/workspace.test.jsx)

Checks behavior against expected results for workspace.

- Declarations · `state`, `p`, `page`, `draw`, `fill`
- Imports · `vitest`, `@testing-library/react`, `react-router-dom`, `@tanstack/react-query`, `frontend/src/pages/Auth.jsx`, `frontend/src/pages/Catalog.jsx`, `frontend/src/pages/Shell.jsx`, `frontend/src/pages/Movements.jsx`, `frontend/src/hooks/data.js`, `frontend/src/api/stock.js`, `frontend/src/api/auth.js`, `frontend/src/api/client.js`

### [frontend/vite.config.js](../frontend/vite.config.js)

Tooling or runtime configuration for vite.

- Imports · `vite`, `@vitejs/plugin-react`, `@tailwindcss/vite`, `node:url`
