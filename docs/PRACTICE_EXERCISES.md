# Thirty exercises

Use a separate practice branch in a private copy with isolated configuration, unique ports, disposable database and release volume. Never point drills at development or live inventory. Run database and browser checks serially. Review [command effects](PROJECT_REFERENCE.md) before running anything. Stop on uncertain target or reset prompts.

## Beginner

### 1. Draw both entry points

Open [backend/src/server.js](../backend/src/server.js). Hint — Find createApp. Deliver a diagram or prediction checked against source.

### 2. Explain one closure

Open [backend/src/services/stock.js](../backend/src/services/stock.js). Hint — Track input. Deliver a diagram or prediction checked against source.

### 3. Predict missing history timestamp

Open [backend/src/repositories/stock.js](../backend/src/repositories/stock.js). Hint — Follow optional chaining. Deliver a diagram or prediction checked against source.

### 4. Map a route parameter

Open [frontend/src/routes/App.jsx](../frontend/src/routes/App.jsx). Hint — Find :id. Deliver a diagram or prediction checked against source.

### 5. Sketch loading and empty views

Open [frontend/src/pages/Catalog.jsx](../frontend/src/pages/Catalog.jsx). Hint — Separate pending from success. Deliver a diagram or prediction checked against source.

### 6. Trace a form error

Open [frontend/src/pages/Auth.jsx](../frontend/src/pages/Auth.jsx). Hint — Submit invalid input in isolation. Deliver a diagram or prediction checked against source.

### 7. Explain cache invalidation

Open [frontend/src/hooks/data.js](../frontend/src/hooks/data.js). Hint — Find invalidate. Deliver a diagram or prediction checked against source.

### 8. Follow a query parameter

Open [frontend/src/hooks/filters.js](../frontend/src/hooks/filters.js). Hint — Use browser back. Deliver a diagram or prediction checked against source.

### 9. Inspect readiness

Open [backend/src/app.js](../backend/src/app.js). Hint — Compare live and health. Deliver a diagram or prediction checked against source.

### 10. Find a permission denial

Open [backend/src/middleware/auth.js](../backend/src/middleware/auth.js). Hint — Compare authenticate and authorize. Deliver a diagram or prediction checked against source.

## Intermediate

### 11. Add bounded reason validation in a scratch test

Open [backend/src/validators/stock.js](../backend/src/validators/stock.js). Hint — Trim before checking length. Deliver a worked example with an assertion or counterexample.

### 12. Modify form guidance

Open [frontend/src/pages/Movements.jsx](../frontend/src/pages/Movements.jsx). Hint — Associate help via aria-describedby. Deliver a worked example with an assertion or counterexample.

### 13. Add a safe filter in a branch

Open [backend/src/validators/catalog.js](../backend/src/validators/catalog.js). Hint — Reject arbitrary SQL. Deliver a worked example with an assertion or counterexample.

### 14. Count active products by category

Open [backend/prisma/schema.prisma](../backend/prisma/schema.prisma). Hint — GROUP BY. Deliver a worked example with an assertion or counterexample.

### 15. Translate history into SQL

Open [backend/src/repositories/stock.js](../backend/src/repositories/stock.js). Hint — Find skip and take. Deliver a worked example with an assertion or counterexample.

### 16. Write a viewer API regression

Open [backend/tests/stock.test.js](../backend/tests/stock.test.js). Hint — Reuse login fixture. Deliver a worked example with an assertion or counterexample.

### 17. Write an empty-state component test

Open [frontend/tests/workspace.test.jsx](../frontend/tests/workspace.test.jsx). Hint — Stub empty page. Deliver a worked example with an assertion or counterexample.

### 18. Diagnose an auth 403

Open [backend/src/routes/auth.js](../backend/src/routes/auth.js). Hint — Inspect header names without secrets. Deliver a worked example with an assertion or counterexample.

### 19. Explain a price edit

Open [backend/src/repositories/analytics.js](../backend/src/repositories/analytics.js). Hint — Hold quantity constant. Deliver a worked example with an assertion or counterexample.

### 20. Test a CSV cell

Open [backend/src/routes/insights.js](../backend/src/routes/insights.js). Hint — Try a formula prefix and comma. Deliver a worked example with an assertion or counterexample.

## Advanced

### 21. Locate rollback boundary

Open [backend/src/repositories/stock.js](../backend/src/repositories/stock.js). Hint — Find three awaited writes. Deliver a trace with expected and observed outcomes.

### 22. Race two issues on isolated PostgreSQL

Open [backend/tests/stock.test.js](../backend/tests/stock.test.js). Hint — Run npm run db:test serially and find simultaneous requests. Deliver a trace with expected and observed outcomes.

### 23. Simulate lost receipt

Open [backend/src/services/stock.js](../backend/src/services/stock.js). Hint — Reuse same actor and key. Deliver a trace with expected and observed outcomes.

### 24. Break a count precondition

Open [backend/src/validators/stock.js](../backend/src/validators/stock.js). Hint — Receive after reading. Deliver a trace with expected and observed outcomes.

### 25. Explain opposing admin edits

Open [backend/src/repositories/administration.js](../backend/src/repositories/administration.js). Hint — Find advisory lock. Deliver a trace with expected and observed outcomes.

### 26. Inspect a plan

Open [backend/scripts/performance.js](../backend/scripts/performance.js). Hint — Use isolated data. Deliver a trace with expected and observed outcomes.

### 27. Start local storage and inspect logs

Open [compose.yaml](../compose.yaml). Hint — Use isolated Compose project and free ports. Deliver a trace with expected and observed outcomes.

### 28. Apply migrations on an empty practice database

Open [backend/prisma/migrations/202612140001_init/migration.sql](../backend/prisma/migrations/202612140001_init/migration.sql). Hint — Verify target first. Deliver a trace with expected and observed outcomes.

### 29. Explain CI failure behavior

Open [.github/workflows/ci.yml](../.github/workflows/ci.yml). Hint — Trace always(). Deliver a trace with expected and observed outcomes.

### 30. Rehearse recovery

Open [deploy/restore-check.js](../deploy/restore-check.js). Hint — Use disposable release only. Deliver a trace with expected and observed outcomes.

## Solutions and expected outcomes

1. Pair server.js with frontend/src/main.jsx and draw the HTTP boundary
2. The transaction callback can read input from the surrounding changeStock invocation
3. A missing latest falls back to zero and current time wins
4. A products detail URL binds one product ID to ProductDetail
5. An empty result is a successful query with no rows. Show a distinct empty message
6. Check that feedback identifies the field before a successful request
7. Map a receipt to products, movements, dashboard, reports and audit
8. Change a search and verify the previous URL restores the filter
9. GET both paths. Only health depends on storage
10. Predict 401 for invalid session and 403 for valid viewer write
11. Try z.string().trim().min(1).max(40) and reject spaces and 41 characters
12. Add a unique help ID and check the accessible description in a component test
13. Allowlist a new enum, map to fixed predicates in repository, include URL and query key, test invalid values
14. SELECT "categoryId", count(*) FROM "Product" WHERE "archivedAt" IS NULL GROUP BY "categoryId"
15. Page three at size ten uses LIMIT 10 OFFSET 20 after deterministic ordering
16. Send a valid authenticated OUT as viewer, expect 403 and identical quantity
17. Render with providers, await visible empty message and verify no editable row
18. Check exact Origin and X-StockFlow-Request value 1 before assuming a password error
19. At four units a one-rupee cost increase adds four to valuation without any movement
20. Verify dangerous text is neutralized, internal quotes doubled and numeric negative delta preserved
21. A failed audit insert must leave neither changed quantity nor movement. Inspect the surrounding transaction
22. Start with one, issue one twice with distinct intents and verify one success, one 409 and one new movement
23. Submit same body twice on fixture. Compare returned IDs and single delta. Change quantity under same key and expect 409
24. Read five, receive one, submit expected five and target four. Assert conflict and six remain
25. Draw where the second actor loses authority before writing
26. EXPLAIN ANALYZE SELECT id FROM "Product" WHERE quantity=0. Compare estimated and actual rows
27. Run npm run db:up then docker compose ps and docker compose logs --tail 20 postgres. Keep logs private
28. Run npm run db:migrate then npm run db:status. Expect no pending migrations. Decline resets
29. A failed verification step can still upload existing coverage. Packaging is independent
30. Run node deploy/restore-check.js and check seven fingerprints and ledger. It removes its own temporary target
