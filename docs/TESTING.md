# Verification

## Phase 10 verification

Phase 10 rerun: 120 backend and 38 frontend tests passed. Backend line coverage was 91.44% and frontend line coverage was 69.20%. See [hosted verification](https://github.com/Dakshexe/stockflow-inventory-management/actions/workflows/ci.yml) for the current run. npm audit returned zero known advisories at this check. Local HTTPS readiness passed and development reconciliation returned zero discrepancies. Phase 9 previously built the Docker images, exercised HTTPS in Chromium and restored all seven tables with matching fingerprints. GitHub Actions runs the verification and packaging jobs. The application is local only.

Earlier counts below are dated checkpoints.

Phase 9 adds deploy/rehearse.js (CA-validated HTTPS API), deploy/browser.js (Chromium with only the rehearsal certificate public key pinned), and deploy/restore-check.js (fresh target and seven table hashes). Run in that order after local packaging. GitHub CI is configured and awaits its first hosted execution.

Run `npm run coverage:backend`, `npm run coverage:frontend`, `npm run lint`, `npm run format:check`, `npm run build`, `npm run test:browser` and `npm run perf`. HTML and json-summary reports are in each workspace’s coverage directory. Thresholds leave a small margin below measured values. Browser checks include keyboard focus, Escape, lifecycle archiving, and five axe audits. Backend test commands must run serially against stockflow_test.

## Phase 7 verification

Run the following commands from the root with Docker active, the local env configured and stockflow_test available.

```powershell
npm.cmd ci
npm.cmd run db:test
npm.cmd run test:frontend
npm.cmd run lint
npm.cmd run format:check
npm.cmd run build
npm.cmd run test:browser
```

[Backend cases](../backend/tests/insights.test.js) add 24 tests to the original 89. They compare dashboard values with independent database reads, test empty tables via transaction-local PostgreSQL temp tables, check archived history and UTC gaps, exercise filtered totals, insert 5,001 disposable test products to check the export cap, and verify audit projections, privileges, revocation and rollback. The concurrency test waits for two HTTP callers in PostgreSQL's lock wait chain before releasing an independent gate. [Frontend cases](../frontend/tests/insights.test.jsx) add 10 to the original 24, covering range changes, empty charts, query invalidation, CSV export/cleanup/errors, admin navigation restrictions, audit filtering and confirmation dialogs.

The real [Chromium extension](../frontend/scripts/browser-insights.js) uses the production frontend against stockflow_test. It compares KPI values to PostgreSQL, checks seven daily buckets, checks the dashboard after stock transactions, filters a report and reads the downloaded CSV bytes, opens audit detail, changes a disposable user's role and deactivates the account. Both revocations return the affected browser to sign-in. Manager/viewer direct admin navigation is restricted. Six Phase 7 screenshots cover desktop, dark mode, mobile and administration. No unexpected page or console errors were recorded. These checks exercised Chromium on the host at 1440×960 and 390×844; physical devices, assistive technology and other browser engines were outside the run.

## Phase 6 browser verification

From the root, run npm ci, npm run test:frontend, npm run db:test, npm run lint, npm run format:check and npm run build. After the seeded test database is ready, run npm run test:browser. The browser runner serves the production build and real Express API on one temporary loopback origin. It explicitly checks both the connection URL and PostgreSQL current_database() before writing. It removes its uniquely identified product, movements, related mutation audits and login family. The normal authentication audit trail can remain in the test database.

Vitest runs 24 frontend cases in frontend/tests. client.test.js models a shared exclusive lock, delayed responses, 401, 403, missing locks and logout during refresh. workspace.test.jsx renders forms and routes with Testing Library, a real QueryClient and mocked API methods. It exercises validation, registration, role controls, server-paged search/filter changes, catalog writes, archive confirmation, loading/empty/error states, all stock forms, stale counts, cache invalidation, duplicate clicks and manual retry of an uncertain operation after navigation.

frontend/scripts/browser-smoke.js uses Playwright Core with locally installed Chromium. Set CHROMIUM_PATH if Chrome/Edge/Chromium is elsewhere. The smoke test covers actual login and cookie rotation across two pages, creates a test product through the UI and drops a successful receipt response. The same-key retry must return 200 after the original 201 and PostgreSQL must contain just one receipt. Desktop and mobile screenshots are in output/playwright. Layout overflow, browser exceptions and unexpected HTTP failures are checked. This covers Chromium on the test host. Other engines, mobile devices and screen readers have not been certified.

## Phase 5 verification

Run `npm run db:test` from the root. The runner checks the test destination and executes four suites serially. Actual run on stockflow_test: 24 database, 15 auth, 28 catalog and 22 inventory cases passed (89 total). The new suite authenticates via Supertest, creates its own products and removes its fixtures. After every stock case it executes the existing verify-ledger.sql and requires zero mismatches.

The overlap helper in backend/tests/stock.test.js takes an independent PostgreSQL row lock, starts competing HTTP calls and polls pg_blocking_pids from another connection. The helper releases the lock only after observing all callers in the blocking chain. Cases allow either legal lock order while checking the committed quantities and HTTP outcomes. Two rollback cases temporarily add a fixture-specific constraint to StockMovement or AuditLog in stockflow_test, exercise the real write failure, check the safe 500 and unchanged state, then remove the constraint. A zero-discrepancy reconciliation alone would not prove overlap or rollback. The development fingerprint comparison and reconciliation are recorded in DEVELOPMENT_LOG.md.

## Phase 4 catalog verification

Run `npm run db:test`. The guarded runner runs database, auth and catalog suites sequentially against stockflow_test. Actual result: 24 + 15 + 28 passed. backend/tests/catalog.test.js logs in as each seeded role and uses uniquely prefixed catalog fixtures. Tests cover validation, duplicate races, parent archive/assignment contention, audit rollback, stable paging and ordering, filters, literal wildcard searches, atomic mutation auditing, preserved ledger records, stock restrictions and role denials. Read-only fingerprints of the seven development tables matched before and after verification. CLI checks are `npm run lint` and `npm run format:check`. No browser build exists yet.

## Phase 3 HTTP integration results

Run `npm run db:test`. The guarded runner generates Prisma Client, deploys pending migrations only to stockflow_test, executes the original 24 cases, then runs backend/tests/auth.test.js with Supertest and Vitest. Actual result: 24/24 database and 15/15 authentication cases passed. Auth cases cover concurrent duplicate registration, strict fields, password hashing, generic credential errors, token validation, cookie scope, revocation and expiry, simultaneous rotation, logout, origin/header rejection, throttling, current-role permissions and deactivation. The test deletes its randomly named users and their dependent rows. Anonymous failed-login audits can remain in the test database. No development data is used. Lint and formatting checks are separate.

## Phase 2 verification against PostgreSQL

From the root, run `npm run db:setup`, `npm run db:validate`, `npm run db:status` and `npm run db:test`. The test runner in backend/scripts/test-database.js validates TEST_DATABASE_URL, switches to NODE_ENV=test, generates the client, applies committed migrations to **stockflow_test** and runs Vitest. The database must be dedicated to this fixture; the suite checks exact demo counts. The runner does not reset either database. Both development and test database names are initialized in a fresh Compose volume. For a missing test database in an existing StockFlow volume, see DEPLOYMENT.md.

**Executed result.** 24 cases passed on PostgreSQL 18.7. Tests cover seed sizes/roles/hashes, precise current-cost valuation, default INR display, every ledger chain, idempotent reruns, duplicate/canonical SKU, archive-at-zero, monetary and stock bounds, foreign keys, movement arithmetic/sign/reason, refresh lifetime, rollback, two-connection row exclusion and unsafe seed destinations. Negative SQL tests use transactions that roll back and assert named constraints and SQLSTATEs. API-level concurrent stock issues and browser flows remain later-phase tests.

Manual verification in PowerShell:

```powershell
docker compose ps
docker compose exec -T postgres pg_isready -U stockflow -d stockflow_dev
docker compose exec -T postgres psql -X -U stockflow -d stockflow_dev -c 'SELECT current_database(), version();'
Get-Content -Raw backend/prisma/verify-ledger.sql | docker compose exec -T postgres psql -X -v ON_ERROR_STOP=1 -U stockflow -d stockflow_dev
npm.cmd run db:seed
npm.cmd run db:studio
```

Reconciliation returns zero discrepancy rows for the fixture. A second seed prints “already seeded”. Open localhost:5555 and follow SF-002 in README.md. Inspect the ledger and its actor relations without editing quantities. Development SQL aggregates yielded 36 products, 414 units, 12 positive low-stock, 6 zero-stock and ₹63,927.25 at current cost. Run `npm run lint` and `npm run format:check` as well. There is no frontend production build in this phase.

## Historical Phase 1 checks

1. From the repository root, install the locked tooling with `npm ci`.
2. Run `npm ls --workspaces --depth=0`. Both local package names should resolve to directories in this checkout.
3. Run `npm run lint` and `npm run format:check`. The first checks existing JavaScript configuration; the second checks supported text files.
4. Open README.md and follow the plan, architecture, database and API links. Inspect the ER diagram in a Mermaid-capable Markdown viewer. Enumerate folders with `git ls-files --cached --others --exclude-standard`, including the empty layer markers.
5. Check ignores with `git check-ignore backend/.env frontend/.env.local`. Inspect `git status --short` before committing.

Actual runs are recorded in [the development log](DEVELOPMENT_LOG.md). This phase contains no application tests or browser build target. npm test and npm run build will become meaningful when implementations exist.

## Planned acceptance tests

| Surface              | Setup and action                                                                                                                          | Observable assertions                                                                                                              |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Session lifecycle    | Register, try sending role, log in with valid and invalid credentials, call me, refresh twice with the same old secret, log out           | Viewer only, uniform login failure, safe user fields, cookie flags, single-use refresh, family revoked, access denied after logout |
| Auth boundary        | Call protected endpoints without cookies, as viewer, as manager and after demotion. Send cross-origin unsafe request.                     | 401 for missing identity, 403 for disallowed role or origin; admin operations restricted                                           |
| Product catalog      | Create, read, patch, search, filter, sort, paginate and archive. Race duplicate canonical SKUs and try writing quantity via PATCH.        | Consistent total and deterministic ordering on static fixture, one duplicate rejected, balances preserved                          |
| Categories/suppliers | Create/read/update/archive, use a missing or archived parent, archive a parent with an active product                                     | Validation or conflict response, no dangling references                                                                            |
| Inventory            | Start at five, receive three, issue two, then count four                                                                                  | Ledger chain 5→8→6→4, actor and reason from trusted inputs; no negative balances                                                   |
| Concurrent issues    | Commit a fixture with one unit, then send two independent OUT requests for one unit concurrently                                          | One success and one conflict, final quantity zero, exactly one additional movement                                                 |
| Rollback             | Against isolated PostgreSQL, cause the movement insert to fail after the balance write (for example a test-only failing database trigger) | Request fails and independent reads find the original balance and no extra movement or audit record; remove fixture in teardown    |
| Reports              | Seed known totals, an archived product, zero balances, UTC boundary events and formula-like cells                                         | Cards reconcile, date boundary included only once, exports match filters and neutralize spreadsheet formulas                       |
| Browser flows        | With Testing Library, navigate protected routes, submit invalid and valid forms, archive via confirm and trigger a refresh failure        | Accessible controls, field errors, refreshed list, expired session handled; cancel preserves data                                  |
| Delivery             | Build both deployable artifacts and start Compose against an empty disposable volume                                                      | Migration succeeds, health becomes ready and the documented demo works                                                             |

Vitest will run suites, Supertest will send requests to an Express app independent of its listening port, and React Testing Library will query controls the way users do. Use a real, dedicated PostgreSQL test database for transaction, constraint and concurrency tests. Isolate fixtures by test run and guard destructive test setup from development/production URLs. Mock browser HTTP responses for component tests; keep separate API/database coverage. Record suite counts, exact commands, failures and fixes only after execution.
