# 22 end-to-end traces

[Study index](START_HERE.md) · [Master guide](MASTER_STUDY_GUIDE.md) · [Questions](INTERVIEW_QA.md) · [Source tour](CODE_WALKTHROUGH.md) · [Request traces](REQUEST_FLOWS.md) · [Practice](PRACTICE_EXERCISES.md) · [Schedule](STUDY_PLAN.md) · [Demo](DEMO_SCRIPT.md) · [Résumé](RESUME.md) · [Quick reference](PROJECT_REFERENCE.md)

Paths use /api/v1. Auth POSTs require exact Origin and X-StockFlow-Request 1. Other application calls require a bearer and server permission. Stock writes require manager or admin, strict input and one READ COMMITTED transaction for balance, movement and audit. Success invalidates related queries. Thrown errors roll writes back. Reads have no business writes. Last two flows are operator procedures outside React. Test links identify related suites, with release evidence in [deployment](DEPLOYMENT.md).

## 1. Registration

[frontend/src/pages/Auth.jsx](../frontend/src/pages/Auth.jsx) → [backend/src/routes/auth.js](../backend/src/routes/auth.js) → [backend/src/services/auth.js](../backend/src/services/auth.js)

Strict identity fields, normalized email and password rules. Hash with bcrypt, insert VIEWER through register.

201 public identity, continue to login. Duplicate email conflicts.

```mermaid
sequenceDiagram
 Auth->>Express: POST /auth/register
 Express->>PostgreSQL: Registration
 PostgreSQL-->>Express: Result or failure
 Express-->>Auth: 201 public identity, continue to login
```

Check [backend/tests/auth.test.js](../backend/tests/auth.test.js).

## 2. Login

[frontend/src/pages/Auth.jsx](../frontend/src/pages/Auth.jsx) → [backend/src/routes/auth.js](../backend/src/routes/auth.js) → [backend/src/services/auth.js](../backend/src/services/auth.js)

Validate credentials, compare hash and check active user. Persist new token family and login audit.

Access in memory, refresh in cookie, fetch me. Wrong credentials fail generically.

```mermaid
sequenceDiagram
 Auth->>Express: POST /auth/login
 Express->>PostgreSQL: Login
 PostgreSQL-->>Express: Result or failure
 Express-->>Auth: Access in memory, refresh in cookie, fetch me
```

Check [backend/tests/auth.test.js](../backend/tests/auth.test.js).

## 3. Protected account

[frontend/src/pages/Shell.jsx](../frontend/src/pages/Shell.jsx) → [backend/src/routes/auth.js](../backend/src/routes/auth.js) → [backend/src/services/auth.js](../backend/src/services/auth.js)

authenticate verifies signature, current family and active user. Read only.

Return identity to context. Invalid access triggers recovery.

```mermaid
sequenceDiagram
 Shell->>Express: GET /auth/me
 Express->>PostgreSQL: Protected account
 PostgreSQL-->>Express: Result or failure
 Express-->>Shell: Return identity to context
```

Check [backend/tests/auth.test.js](../backend/tests/auth.test.js).

## 4. Refresh

[frontend/src/context/session.jsx](../frontend/src/context/session.jsx) → [backend/src/routes/auth.js](../backend/src/routes/auth.js) → [backend/src/services/auth.js](../backend/src/services/auth.js)

Web Lock and shared promise gate changeSession. Digest cookie and atomically consume token and insert successor.

Replace cookie and memory access. Missing session requires login.

```mermaid
sequenceDiagram
 session->>Express: POST /auth/refresh
 Express->>PostgreSQL: Refresh
 PostgreSQL-->>Express: Result or failure
 Express-->>session: Replace cookie and memory access
```

Check [backend/tests/auth.test.js](../backend/tests/auth.test.js).

## 5. Replay detection

[frontend/src/context/session.jsx](../frontend/src/context/session.jsx) → [backend/src/routes/auth.js](../backend/src/routes/auth.js) → [backend/src/services/auth.js](../backend/src/services/auth.js)

A previously consumed token reaches changeSession. Detect reuse and commit family revocation.

Reject replay and require sign-in. Even a valid successor loses authority.

```mermaid
sequenceDiagram
 session->>Express: POST /auth/refresh
 Express->>PostgreSQL: Replay detection
 PostgreSQL-->>Express: Result or failure
 Express-->>session: Reject replay and require sign-in
```

Check [backend/tests/auth.test.js](../backend/tests/auth.test.js).

## 6. Logout

[frontend/src/pages/Shell.jsx](../frontend/src/pages/Shell.jsx) → [backend/src/routes/auth.js](../backend/src/routes/auth.js) → [backend/src/services/auth.js](../backend/src/services/auth.js)

changeSession in logout mode revokes family. Client discards stale in-flight results.

204 clears cookie. Clear client state and cache. Network failure leaves remote completion uncertain.

```mermaid
sequenceDiagram
 Shell->>Express: POST /auth/logout
 Express->>PostgreSQL: Logout
 PostgreSQL-->>Express: Result or failure
 Express-->>Shell: 204 clears cookie
```

Check [backend/tests/auth.test.js](../backend/tests/auth.test.js).

## 7. Create product

[frontend/src/pages/Catalog.jsx](../frontend/src/pages/Catalog.jsx) → [backend/src/routes/catalog.js](../backend/src/routes/catalog.js) → [backend/src/services/catalog.js](../backend/src/services/catalog.js)

Manager or admin. Strict schema. mutate checks and locks active parents, creates zero balance and audit together.

201 refresh catalog. Duplicate SKU conflicts.

```mermaid
sequenceDiagram
 Catalog->>Express: POST /products
 Express->>PostgreSQL: Create product
 PostgreSQL-->>Express: Result or failure
 Express-->>Catalog: 201 refresh catalog
```

Check [backend/tests/catalog.test.js](../backend/tests/catalog.test.js).

## 8. Filtered list

[frontend/src/pages/Catalog.jsx](../frontend/src/pages/Catalog.jsx) → [backend/src/routes/catalog.js](../backend/src/routes/catalog.js) → [backend/src/services/catalog.js](../backend/src/services/catalog.js)

All roles. list parses allowlisted sort and filters, queries matching rows and count with stable ID tie-breaker.

Render keyed page or empty state. Reject unsupported parameters.

```mermaid
sequenceDiagram
 Catalog->>Express: GET /products?q=cable&page=1
 Express->>PostgreSQL: Filtered list
 PostgreSQL-->>Express: Result or failure
 Express-->>Catalog: Render keyed page or empty state
```

Check [backend/tests/catalog.test.js](../backend/tests/catalog.test.js).

## 9. Archive

[frontend/src/pages/Catalog.jsx](../frontend/src/pages/Catalog.jsx) → [backend/src/routes/catalog.js](../backend/src/routes/catalog.js) → [backend/src/services/catalog.js](../backend/src/services/catalog.js)

Manager or admin. Validate UUID. mutate locks product, checks zero and timestamps archive with audit.

Refresh list, keep history. Nonzero balance conflicts.

```mermaid
sequenceDiagram
 Catalog->>Express: DELETE /products/{id}
 Express->>PostgreSQL: Archive
 PostgreSQL-->>Express: Result or failure
 Express-->>Catalog: Refresh list, keep history
```

Check [backend/tests/catalog.test.js](../backend/tests/catalog.test.js).

## 10. Receipt

[frontend/src/pages/Movements.jsx](../frontend/src/pages/Movements.jsx) → [backend/src/routes/stock.js](../backend/src/routes/stock.js) → [backend/src/services/stock.js](../backend/src/services/stock.js)

Positive quantity and reason. changeStock locks active product and adds three to zero.

201 receipt shows three. Overflow conflicts.

```mermaid
sequenceDiagram
 Movements->>Express: POST /stock/in
 Express->>PostgreSQL: Receipt
 PostgreSQL-->>Express: Result or failure
 Express-->>Movements: 201 receipt shows three
```

Check [backend/tests/stock.test.js](../backend/tests/stock.test.js).

## 11. Issue

[frontend/src/pages/Movements.jsx](../frontend/src/pages/Movements.jsx) → [backend/src/routes/stock.js](../backend/src/routes/stock.js) → [backend/src/services/stock.js](../backend/src/services/stock.js)

Validate positive amount. changeStock subtracts two from locked three.

201 shows one, refresh history. Another two conflicts.

```mermaid
sequenceDiagram
 Movements->>Express: POST /stock/out
 Express->>PostgreSQL: Issue
 PostgreSQL-->>Express: Result or failure
 Express-->>Movements: 201 shows one, refresh history
```

Check [backend/tests/stock.test.js](../backend/tests/stock.test.js).

## 12. Adjustment

[frontend/src/pages/Movements.jsx](../frontend/src/pages/Movements.jsx) → [backend/src/routes/stock.js](../backend/src/routes/stock.js) → [backend/src/services/stock.js](../backend/src/services/stock.js)

Compare expectedQuantity to locked balance. From one to target four append delta three.

201 shows four. Stale or unchanged count returns 409 and requires review.

```mermaid
sequenceDiagram
 Movements->>Express: POST /stock/adjust
 Express->>PostgreSQL: Adjustment
 PostgreSQL-->>Express: Result or failure
 Express-->>Movements: 201 shows four
```

Check [backend/tests/stock.test.js](../backend/tests/stock.test.js).

## 13. Concurrent issue

[frontend/src/pages/Movements.jsx](../frontend/src/pages/Movements.jsx) → [backend/src/routes/stock.js](../backend/src/routes/stock.js) → [backend/src/services/stock.js](../backend/src/services/stock.js)

Two distinct intents. Second transaction waits for first to release last unit row, then reads zero.

One 201 and one 409. Refetch zero and verify only one OUT.

```mermaid
sequenceDiagram
 Movements->>Express: POST /stock/out twice
 Express->>PostgreSQL: Concurrent issue
 PostgreSQL-->>Express: Result or failure
 Express-->>Movements: One 201 and one 409
```

Check [backend/tests/stock.test.js](../backend/tests/stock.test.js).

## 14. Idempotent retry

[frontend/src/pages/Movements.jsx](../frontend/src/pages/Movements.jsx) → [backend/src/routes/stock.js](../backend/src/routes/stock.js) → [backend/src/services/stock.js](../backend/src/services/stock.js)

After lost response send frozen payload. priorRequest locks actor-derived ID and compares committed movement.

Return original receipt, no second increment. Changed intent under same key conflicts.

```mermaid
sequenceDiagram
 Movements->>Express: POST /stock/in with Idempotency-Key
 Express->>PostgreSQL: Idempotent retry
 PostgreSQL-->>Express: Result or failure
 Express-->>Movements: Return original receipt, no second increment
```

Check [backend/tests/stock.test.js](../backend/tests/stock.test.js).

## 15. Dashboard

[frontend/src/pages/Dashboard.jsx](../frontend/src/pages/Dashboard.jsx) → [backend/src/routes/insights.js](../backend/src/routes/insights.js) → [backend/src/repositories/analytics.js](../backend/src/repositories/analytics.js)

Validate date range. dashboard reads current aggregates and dated history in one repeatable-read transaction.

Cache KPIs and plot series. Invalid window fails validation.

```mermaid
sequenceDiagram
 Dashboard->>Express: GET /dashboard/stats?range=7
 Express->>PostgreSQL: Dashboard
 PostgreSQL-->>Express: Result or failure
 Express-->>Dashboard: Cache KPIs and plot series
```

Check [backend/tests/insights.test.js](../backend/tests/insights.test.js).

## 16. Export

[frontend/src/pages/Reports.jsx](../frontend/src/pages/Reports.jsx) → [backend/src/routes/insights.js](../backend/src/routes/insights.js) → [backend/src/repositories/analytics.js](../backend/src/repositories/analytics.js)

Validate filters. report selects all matching rows in bounded snapshot, csv escapes cells.

Blob download and URL cleanup. Narrow filters above 5000 matches.

```mermaid
sequenceDiagram
 Reports->>Express: GET /reports/export?kind=valuation
 Express->>PostgreSQL: Export
 PostgreSQL-->>Express: Result or failure
 Express-->>Reports: Blob download and URL cleanup
```

Check [backend/tests/insights.test.js](../backend/tests/insights.test.js).

## 17. Audit detail

[frontend/src/pages/Administration.jsx](../frontend/src/pages/Administration.jsx) → [backend/src/routes/insights.js](../backend/src/routes/insights.js) → [backend/src/repositories/administration.js](../backend/src/repositories/administration.js)

Admin only. Parse UUID, adminDetail selects event and actor. Read only.

Render metadata. Missing event returns 404.

```mermaid
sequenceDiagram
 Administration->>Express: GET /audit-logs/{id}
 Express->>PostgreSQL: Audit detail
 PostgreSQL-->>Express: Result or failure
 Express-->>Administration: Render metadata
```

Check [backend/tests/insights.test.js](../backend/tests/insights.test.js).

## 18. Role change

[frontend/src/pages/Administration.jsx](../frontend/src/pages/Administration.jsx) → [backend/src/routes/insights.js](../backend/src/routes/insights.js) → [backend/src/repositories/administration.js](../backend/src/repositories/administration.js)

Confirm strict role. updateAccount serializes, rechecks actor, locks target, changes role and revokes sessions with audit.

Refresh directory and audit. Actual self-change conflicts.

```mermaid
sequenceDiagram
 Administration->>Express: PATCH /users/{id}/role
 Express->>PostgreSQL: Role change
 PostgreSQL-->>Express: Result or failure
 Express-->>Administration: Refresh directory and audit
```

Check [backend/tests/insights.test.js](../backend/tests/insights.test.js).

## 19. Deactivation

[frontend/src/pages/Administration.jsx](../frontend/src/pages/Administration.jsx) → [backend/src/routes/insights.js](../backend/src/routes/insights.js) → [backend/src/repositories/administration.js](../backend/src/repositories/administration.js)

Send boolean active false. Same locked account transaction checks last admin and revokes sessions.

Show inactive, next protected call rejected. Last-admin removal blocked.

```mermaid
sequenceDiagram
 Administration->>Express: PATCH /users/{id}/status
 Express->>PostgreSQL: Deactivation
 PostgreSQL-->>Express: Result or failure
 Express-->>Administration: Show inactive, next protected call rejected
```

Check [backend/tests/insights.test.js](../backend/tests/insights.test.js).

## 20. Competing administrators

[frontend/src/pages/Administration.jsx](../frontend/src/pages/Administration.jsx) → [backend/src/routes/insights.js](../backend/src/routes/insights.js) → [backend/src/repositories/administration.js](../backend/src/repositories/administration.js)

Each tries demoting the other. Advisory lock forces waiting actor to revalidate session after first commit.

Only authorized change persists. Losing session must reauthenticate.

```mermaid
sequenceDiagram
 Administration->>Express: PATCH /users/{id}/role twice
 Express->>PostgreSQL: Competing administrators
 PostgreSQL-->>Express: Result or failure
 Express-->>Administration: Only authorized change persists
```

Check [backend/tests/insights.test.js](../backend/tests/insights.test.js).

## 21. Release startup

[compose.prod.yml](../compose.prod.yml)

Operator checks private config, DB health then migrate deploy. Bootstrap first admin separately. API health gates ingress.

Nginx serves SPA and API. Failed migration blocks startup. Check deploy/rehearse.js.

```mermaid
sequenceDiagram
 Compose->>Docker: compose.prod.yml
 Docker->>PostgreSQL: Release startup
 PostgreSQL-->>Docker: Result or failure
 Docker-->>Compose: Nginx serves SPA and API
```

Check [deploy/rehearse.js](../deploy/rehearse.js).

## 22. Restore

[deploy/restore-check.js](../deploy/restore-check.js)

Use private local release credentials. Dump and restore into unique empty target. Compare seven table hashes and ledger on quiet source.

Inspect process outcome. Mismatch requires investigation. Script removes its own target.

```mermaid
sequenceDiagram
 Operator->>Docker: node deploy/restore-check.js
 Docker->>PostgreSQL: Restore
 PostgreSQL-->>Docker: Result or failure
 Docker-->>Operator: Inspect process outcome
```

Check [deploy/restore-check.js](../deploy/restore-check.js).
