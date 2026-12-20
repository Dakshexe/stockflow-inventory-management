# StockFlow reference

[Study index](START_HERE.md) · [Master guide](MASTER_STUDY_GUIDE.md) · [Questions](INTERVIEW_QA.md) · [Source tour](CODE_WALKTHROUGH.md) · [Request traces](REQUEST_FLOWS.md) · [Practice](PRACTICE_EXERCISES.md) · [Schedule](STUDY_PLAN.md) · [Demo](DEMO_SCRIPT.md) · [Résumé](RESUME.md) · [Quick reference](PROJECT_REFERENCE.md)

Search and page products, categories and suppliers. Create products at zero and archive only when empty. Record receipts, issues and physical adjustments with movement history. Review dashboard trends, category distribution, current INR valuation, low stock and out-of-stock items. Filter and export four reports. Manage roles, account status and audit history. The React workspace includes responsive navigation, theme controls, account and login recovery.

User owns identity and permissions. RefreshToken tracks sessions. Category and Supplier classify Product. StockMovement records signed changes. AuditLog records attributed events.

| Capability                                                                | VIEWER | MANAGER | ADMIN |
| ------------------------------------------------------------------------- | ------ | ------- | ----- |
| Dashboard, reports including CSV, catalog and movement reads, own account | yes    | yes     | yes   |
| Catalog writes and stock operations                                       | no     | yes     | yes   |
| Users, roles, status and audit logs                                       | no     | no      | yes   |

## Browser routes

```text
/ overview
/login /register /account
/dashboard /reports
/products /products/:id /categories /suppliers
/movements /movements/:id
/stock/in /stock/out /stock/adjust
/users /users/:id /audit-logs /audit-logs/:id
```

## HTTP inventory

GET reads. POST, PATCH and DELETE can change records or sessions. See [backend/openapi.json](../backend/openapi.json) and [backend/src/app.js](../backend/src/app.js).

```text
POST /api/v1/auth/register
POST /api/v1/auth/login
POST /api/v1/auth/refresh
POST /api/v1/auth/logout
GET /api/v1/auth/me
GET /api/v1/categories
POST /api/v1/categories
GET /api/v1/categories/{id}
PATCH /api/v1/categories/{id}
DELETE /api/v1/categories/{id}
GET /api/v1/suppliers
POST /api/v1/suppliers
GET /api/v1/suppliers/{id}
PATCH /api/v1/suppliers/{id}
DELETE /api/v1/suppliers/{id}
GET /api/v1/products
POST /api/v1/products
GET /api/v1/products/{id}
PATCH /api/v1/products/{id}
DELETE /api/v1/products/{id}
POST /api/v1/stock/in
POST /api/v1/stock/out
POST /api/v1/stock/adjust
GET /api/v1/stock/movements
GET /api/v1/stock/movements/{id}
GET /api/v1/dashboard/stats
GET /api/v1/reports/valuation
GET /api/v1/reports/low-stock
GET /api/v1/reports/out-of-stock
GET /api/v1/reports/movements
GET /api/v1/reports/export
GET /api/v1/users
GET /api/v1/users/{id}
GET /api/v1/audit-logs
GET /api/v1/audit-logs/{id}
PATCH /api/v1/users/{id}/role
PATCH /api/v1/users/{id}/status
GET /api/v1/live
GET /api/v1/health
GET /api/v1/openapi.json
```

## Configuration

Keep server values private. NODE_ENV selects runtime mode. PORT and APP_ORIGIN specify listener and allowed frontend. POSTGRES_PORT and POSTGRES_PASSWORD configure development storage. DATABASE_URL and TEST_DATABASE_URL must point at separate databases. DEMO_PASSWORD belongs only to development. JWT_SECRET signs access claims. ACCESS_TTL_SECONDS and REFRESH_TTL_SECONDS bound lifetime. VITE_API_BASE is public. Release uses WAREHOUSE_PASSWORD, RELEASE_JWT_KEY, RELEASE_ORIGIN and RELEASE_PORT. Compare [.env.example](../.env.example) and [.env.production.example](../.env.production.example).

## Root commands

| Command                     | Effect                                       | Underlying script                                                                                                                        |
| --------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev:frontend`      | Starts service                               | `npm run dev -w @stockflow/frontend`                                                                                                     |
| `npm run build`             | Writes local files                           | `npm run build -w @stockflow/frontend`                                                                                                   |
| `npm run test:frontend`     | Check only                                   | `npm test -w @stockflow/frontend`                                                                                                        |
| `npm run test:browser`      | Writes disposable test data. Run serially    | `node frontend/scripts/browser-smoke.js`                                                                                                 |
| `npm run start`             | Starts service                               | `node backend/src/server.js`                                                                                                             |
| `npm run db:env`            | Writes local files                           | `node backend/scripts/local-env.js`                                                                                                      |
| `npm run db:up`             | Starts service                               | `docker compose up -d --wait postgres`                                                                                                   |
| `npm run db:generate`       | Writes local files                           | `npm run generate -w @stockflow/backend`                                                                                                 |
| `npm run db:validate`       | Check only                                   | `npm run validate -w @stockflow/backend`                                                                                                 |
| `npm run db:migrate`        | Changes database. Verify target first        | `npm run migrate -w @stockflow/backend`                                                                                                  |
| `npm run db:status`         | Check only                                   | `npm run status -w @stockflow/backend`                                                                                                   |
| `npm run db:seed`           | Changes database. Verify target first        | `npm run seed -w @stockflow/backend`                                                                                                     |
| `npm run db:studio`         | Interactive database editor. Can mutate rows | `npm run studio -w @stockflow/backend`                                                                                                   |
| `npm run db:test`           | Writes disposable test data. Run serially    | `node backend/scripts/test-database.js`                                                                                                  |
| `npm run db:setup`          | Changes database. Verify target first        | `npm run db:env && node backend/scripts/check-local.js && npm run db:up && npm run db:generate && npm run db:migrate && npm run db:seed` |
| `npm run lint`              | Check only                                   | `eslint .`                                                                                                                               |
| `npm run format`            | Writes local files                           | `prettier . --write`                                                                                                                     |
| `npm run format:check`      | Check only                                   | `prettier . --check`                                                                                                                     |
| `npm run coverage:backend`  | Writes disposable test data. Run serially    | `node backend/scripts/test-database.js --coverage`                                                                                       |
| `npm run coverage:frontend` | Writes local files                           | `npm test -w @stockflow/frontend -- --coverage`                                                                                          |
| `npm run perf`              | Writes disposable test data. Run serially    | `node backend/scripts/performance.js`                                                                                                    |

Set CHROMIUM_PATH to an installed Chromium executable for browser tests. Run db:test before perf. db:migrate applies committed migrations. Author changes only against a separate sandbox. Never reset to fix a startup problem.

From the root with Node 24.11+ on the 24.x line and Docker Desktop running, use npm ci on a fresh checkout with the API stopped. First-time local setup runs npm run db:setup (creates local configuration, starts PostgreSQL, generates Prisma, migrates and seeds). For an initialized checkout run the following in PowerShell.

```powershell
npm.cmd run db:up
npm.cmd run db:generate
npm.cmd start
```

In another terminal run `npm.cmd run dev:frontend`. Open http://localhost:5173. Use the local demo email for your role (admin, manager or viewer at stockflow.example) and the private DEMO_PASSWORD. Verify http://localhost:3000/api/v1/health.

For an existing isolated release use

```powershell
docker compose --env-file .release/local.env -f compose.prod.yml up -d --build
docker compose --env-file .release/local.env -f compose.prod.yml ps
```

Open https://localhost:18443. This instance has separate accounts and a self-signed certificate. For a fresh rehearsal, run `node deploy/init-local.js` before Compose and `node deploy/rehearse.js` after readiness. The latter writes disposable records. See [deployment](DEPLOYMENT.md).

## Release operations

Read-only status and private logs

```powershell
docker compose --env-file .release/local.env -f compose.prod.yml ps
docker compose --env-file .release/local.env -f compose.prod.yml logs --tail 30 api
curl.exe --cacert .release/tls/cert.pem https://localhost:18443/api/v1/health
```

Writes a custom backup inside the container. Copy it to protected storage using [release instructions](DEPLOYMENT.md) before replacement. The restore check independently creates and drops its own disposable database. Browser verification creates session activity.

```powershell
docker compose --env-file .release/local.env -f compose.prod.yml exec -T postgres pg_dump -Fc -U warehouse -d warehouse -f /tmp/warehouse.dump
node deploy/restore-check.js
node deploy/browser.js
```

## Troubleshooting

- Docker pipe missing → verify docker version shows a server and start Docker Desktop Linux engine.
- Port conflict → check 55432 versus container 5432 and both connection URLs.
- Locked bcrypt → keep running API intact and use a separate clean workspace for npm ci.
- 401 → check development versus rehearsal identity and session expiry. 403 → check role and auth Origin. 409 → inspect conflict code before retrying.
- 503 → compare /live with /health and check PostgreSQL. For an uncertain receipt inspect history before creating another key.

Begin at [frontend/src/main.jsx](../frontend/src/main.jsx) and [backend/src/server.js](../backend/src/server.js). Trace [frontend/src/pages/Movements.jsx](../frontend/src/pages/Movements.jsx) → [backend/src/services/stock.js](../backend/src/services/stock.js) → [backend/src/repositories/stock.js](../backend/src/repositories/stock.js) → [backend/tests/stock.test.js](../backend/tests/stock.test.js).
