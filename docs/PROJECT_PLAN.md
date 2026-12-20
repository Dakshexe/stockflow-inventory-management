# Project plan

Phase 10 completes the agreed local portfolio scope. [Study materials](START_HERE.md) cover source, interview preparation, demonstration and résumé. Public hosting and repository publication remain outside scope. No additional phase is underway.

Phase 8 review and measurements are recorded in [Development log](DEVELOPMENT_LOG.md), [Security](SECURITY.md) and [Performance](PERFORMANCE.md). Phase 9 completed the local rehearsal.

**Historical checkpoint · Phase 7 delivered.** Dashboard analytics, four paginated reports, authenticated CSV exports, audit browsing and user administration are implemented. The schema and existing migration remain sufficient. Earlier checkpoints below describe the scope at their respective handoffs.

**Checkpoint: Phase 6 frontend handoff (historical).** The browser consumes the existing auth, catalog and stock APIs. The workspace includes protected/role-aware routes, server-paged lists, forms, confirmations, movement history, mobile navigation and theme preferences. Web Locks coordinate cookie changes across tabs. Each stock submission has a frozen payload and UUID. Verification includes the frontend unit/component suite, the original backend suites, a production build and an isolated real-browser walkthrough. Analytics and administration followed in Phase 7.

**Phase 5 review.** The inventory service, five /stock operations, durable keyed replay, concurrency tests and OpenAPI documentation are delivered. Products still start at zero; receive opening units via /stock/in so they have an attributed movement.

**Frontend requirement for Phase 6.** Coordinate one in-flight access-token refresh across requests and tabs. Concurrent reuse of an old refresh cookie revokes its session family. Disable duplicate stock submissions, retain the same UUID key and payload across a retry of one intended action, and never blindly retry unkeyed stock mutations or a stale physical count.

**Phase 4 review.** All fifteen catalog operations run against the existing schema. Verified CRUD, archive rules, race handling, read filtering and atomic auditing through the guarded database runner. Movement endpoints shipped in Phase 5.

**Phase 3 review.** Auth routes, readiness, current-role checks, permission middleware, audit events, OpenAPI and HTTP tests are implemented. User administration and audit browsing remain future endpoints. Phase 3 used the existing schema without migrations.

The following gates are ordered deliverables. Each gate includes a teaching handoff, review of the preceding functionality, applicable tests/lint/build and updates to the four living documents named in AGENTS.md.

| Phase                   | Deliverable and affected areas                                                                                                                                                                     | Exit evidence                                                                                                                                |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 · Planning and setup  | Inventory the tools and repository. Create private ESM workspaces, tracked folders, style tooling, designs and teaching material.                                                                  | Workspace discovery, lint, format and documentation checks. See [log](DEVELOPMENT_LOG.md).                                                   |
| 2 · Persistence         | Configure PostgreSQL and Prisma under backend/prisma and backend/src/config. Add all seven models, SQL constraints, indexes, migrations, isolated local configuration and a development-only seed. | Apply migrations to a disposable DB, seed and rerun safely, verify relationships, constraints and opening balances against movements.        |
| 3 · Identity            | Add Express entry points, middleware, auth routes and admin user management. Document configuration and OpenAPI.                                                                                   | Register as viewer, log in, get current user, rotate and revoke, reject invalid credentials, untrusted origins and insufficient roles.       |
| 4 · Catalog             | Build repositories, services and validated CRUD endpoints for products, categories and suppliers.                                                                                                  | Exercise uniqueness, search, all filters, stable sorting/paging, archive restrictions and forbidden quantity fields. Products start at zero. |
| 5 · Inventory           | Introduce the movement service, transaction and history queries. Reuse the transaction path for nonzero opening balances.                                                                          | Test in/out/count adjustments, parallel issues, rollback and history with a real database.                                                   |
| 6 · Browser application | Scaffold Vite React JS, Tailwind, shadcn/ui in JS mode, Router, Query, forms and feature pages; connect auth, CRUD, stock and admin screens.                                                       | Test protected navigation, form errors, mutations and cache refresh. Check mobile, keyboard, themes, table states and production build.      |
| 7 · Operational insight | Add database-backed cards, charts, recent activity, reports, date ranges, CSV and audit reader.                                                                                                    | Reconcile totals against a known ledger, test UTC boundaries, archived records, scoped access and spreadsheet-safe export.                   |
| 8 · Verification        | Expand Vitest, Supertest and Testing Library coverage; review logging, session controls, secrets, accessibility and edge cases.                                                                    | Document executed suites, fix reproducible failures and repeat regression checks.                                                            |
| 9 · Delivery            | Add Dockerfiles, Compose app services, CI with ephemeral PostgreSQL, secret examples and deployment instructions.                                                                                  | Build containers, migrate a clean database, check readiness and execute the pipeline steps.                                                  |
| 10 · Portfolio handoff  | Align references, diagrams, Q&A, demo, exercises and resume bullets with delivered source.                                                                                                         | Walk a fresh clone through setup and demo; audit every acceptance criterion and record limitations.                                          |

## Phase 1 review

Read the architecture alongside the ER diagram. Trace two users issuing the last unit of one SKU; identify which layer decides the rule and which system enforces it. The concrete setup code is in the three package manifests and eslint.config.js. The [testing guide](TESTING.md) contains the repeatable verification steps. There are no API or UI implementations yet.

## Phase 2 review

The PostgreSQL 18 development and test databases have migration 202612140001_init. All seven models are in backend/prisma/schema.prisma. The committed SQL adds checks for money, balances, archive state, movement arithmetic and token lifetime. The development fixture has 36 products, 6 categories, 6 suppliers, 3 roles and 78 historical movements. The seed writer uses a row lock and one transaction for the fixture. All 24 database suite cases passed. The reconciliation query returned zero discrepancy rows on stockflow_dev.

Approved design: one location, one currency, current-cost valuation, zero stock for archive, PostgreSQL transactions/row locks and handwritten JavaScript. Change display currency in frontend/src/utils/currency.js; its default is INR. Authentication and the public inventory writer shipped in Phases 3 and 5.

## Decisions for later phases

- Treat StockFlow as one organization's inventory in one logical location. Product status means active or archived; stock status is derived.
- Keep money in one configured currency. Value on-hand units at current cost. Historical valuation would need its own pricing history.
- Default new accounts to VIEWER. Use a local environment-supplied demo password during development seeding. Privileged role changes require an admin.
- Introduce library dependencies in their owning phase and verify stable releases, supported Node versions and peer requirements together. Retain the root lockfile.
- Phase 2 delivered local database infrastructure for migrations. Phase 9 adds the full deployment stack.
