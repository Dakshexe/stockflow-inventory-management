# StockFlow — Inventory Management System

[![Verify StockFlow](https://github.com/Dakshexe/stockflow-inventory-management/actions/workflows/ci.yml/badge.svg)](https://github.com/Dakshexe/stockflow-inventory-management/actions/workflows/ci.yml)

**[Start here for interviews and source navigation](docs/START_HERE.md)**

StockFlow is a JavaScript inventory application for a single stockroom. A manager can receive, issue and recount items while viewers inspect current balances and history. The interesting case is two people issuing the last unit. PostgreSQL orders those writes, and each successful change leaves a movement and an audit event. The local release runs over HTTPS.

Search and page products, categories and suppliers. Create products at zero and archive only when empty. Record receipts, issues and physical adjustments with movement history. Review dashboard trends, category distribution, current INR valuation, low stock and out-of-stock items. Filter and export four reports. Manage roles, account status and audit history. The React workspace includes responsive navigation, theme controls, account and login recovery.

![StockFlow dashboard](docs/screenshots/dashboard-desktop.png)

![Filtered reports workspace](docs/screenshots/reports.png)

[Login](docs/screenshots/login.png) · [Product management](docs/screenshots/products-desktop.png) · [Desktop dashboard](docs/screenshots/dashboard-desktop.png) · [Dark dashboard](docs/screenshots/dashboard-dark.png) · [Mobile dashboard](docs/screenshots/dashboard-mobile.png) · [Reports](docs/screenshots/reports.png) · [Audit logs](docs/screenshots/audit-logs.png) · [Users](docs/screenshots/users.png)

## Technology stack

| Layer        | Tools                                                             |
| ------------ | ----------------------------------------------------------------- |
| Browser      | React, Vite, React Router, TanStack Query, Tailwind CSS, Recharts |
| API          | Node.js, Express, Zod                                             |
| Persistence  | PostgreSQL, Prisma                                                |
| Identity     | bcrypt, signed JWT access tokens, rotating refresh cookies        |
| Verification | Vitest, Supertest, React Testing Library, Playwright Core         |
| Delivery     | Docker Compose, Nginx, GitHub Actions                             |
| Development  | JavaScript ES modules, npm workspaces, ESLint, Prettier           |

## Architecture

React, Vite, Tailwind CSS and TanStack Query power the browser. The Node.js and Express API uses Zod, Prisma and PostgreSQL. Docker Compose packages the local release.

```mermaid
flowchart LR
 Browser --> React -->|Fetch| Express --> Prisma --> PostgreSQL
 Nginx -->|static assets| Browser
 Nginx -->|/api/v1| Express
```

[Seven-model database diagram](docs/DATABASE_DESIGN.md) · [HTTP contract](backend/openapi.json) · [Security review](docs/SECURITY.md)

Login compares a salted bcrypt hash. Access JWT stays in memory. HttpOnly cookie rotates under Web Locks. Replay revokes a family. Server checks current role. Strict Zod shapes, Helmet, exact auth origin, rate limits and parameter binding protect separate boundaries.

A keyed stock request takes an advisory lock, checks for replay, locks the product, reads balance and commits quantity, movement and audit together. A recount checks expected balance. Reuse the original key and frozen intent after uncertainty. Dashboard reads one repeatable snapshot. CSV escapes quotes and neutralizes dangerous text. Admin edits serialize and recheck authority before revoking target sessions.

## Getting started

Install Node.js 24.11 or later in the 24.x series, Git and Docker with Compose v2. Start the Docker engine. Use PowerShell 5.1 commands below. On Linux or macOS substitute npm for npm.cmd.

```powershell
git clone https://github.com/Dakshexe/stockflow-inventory-management.git
Set-Location stockflow-inventory-management
npm.cmd ci
npm.cmd run db:setup
npm.cmd start
```

In a second terminal at the repository root run npm.cmd run dev:frontend. Setup generates private local passwords, starts PostgreSQL, generates the client, deploys the migration and seeds three demo roles.

## Existing installation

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

Open https://localhost:18443. This instance has separate accounts and a self-signed certificate. For a fresh rehearsal, run `node deploy/init-local.js` before Compose and `node deploy/rehearse.js` after readiness. The latter writes disposable records. See [deployment](docs/DEPLOYMENT.md).

## Verify

Run from an initialized workspace with separate test storage. Backend checks write isolated fixtures.

```powershell
npm.cmd run coverage:backend
npm.cmd run coverage:frontend
npm.cmd run lint
npm.cmd run format:check
npm.cmd run build
npm.cmd audit
```

Phase 10 rerun: 120 backend and 38 frontend tests passed. Backend line coverage was 91.44% and frontend line coverage was 69.20%. See [hosted verification](https://github.com/Dakshexe/stockflow-inventory-management/actions/workflows/ci.yml) for the current run. npm audit returned zero known advisories at this check. Local HTTPS readiness passed and development reconciliation returned zero discrepancies. Phase 9 previously built the Docker images, exercised HTTPS in Chromium and restored all seven tables with matching fingerprints. GitHub Actions runs the verification and packaging jobs. The application is local only.

One location, INR and current unit costs. Single-process throttling, shared proxy quota and a 5,000-row export cap. Retry intent is held in browser memory. Local measurements establish neither production capacity nor complete security or accessibility. No public hosting.

## Documentation

| Document                                         | Use it to                                                  |
| ------------------------------------------------ | ---------------------------------------------------------- |
| [MASTER_STUDY_GUIDE](docs/MASTER_STUDY_GUIDE.md) | Learn fundamentals and trace implementation in 30 chapters |
| [STUDY_PLAN](docs/STUDY_PLAN.md)                 | Schedule fourteen days or three-day revision               |
| [INTERVIEW_GUIDE](docs/INTERVIEW_GUIDE.md)       | Choose a technical narrative                               |
| [INTERVIEW_QA](docs/INTERVIEW_QA.md)             | Answer 150 questions aloud                                 |
| [CODE_WALKTHROUGH](docs/CODE_WALKTHROUGH.md)     | Find declarations, dependencies and consumers              |
| [REQUEST_FLOWS](docs/REQUEST_FLOWS.md)           | Trace 22 requests and operational workflows                |
| [PRACTICE_EXERCISES](docs/PRACTICE_EXERCISES.md) | Solve 30 tasks before checking solutions                   |
| [PROJECT_REFERENCE](docs/PROJECT_REFERENCE.md)   | Look up routes, scripts, side effects and troubleshooting  |
| [CHEAT_SHEET](docs/CHEAT_SHEET.md)               | Revise in fifteen minutes                                  |
| [DEMO_SCRIPT](docs/DEMO_SCRIPT.md)               | Rehearse timed presentations                               |
| [RESUME](docs/RESUME.md)                         | Select evidence-based portfolio wording                    |
| [ARCHITECTURE](docs/ARCHITECTURE.md)             | Compare layers and historical proposals                    |
| [DATABASE_DESIGN](docs/DATABASE_DESIGN.md)       | Inspect relations and constraints                          |
| [API_DOCUMENTATION](docs/API_DOCUMENTATION.md)   | Try HTTP examples                                          |
| [SECURITY](docs/SECURITY.md)                     | Review threat boundaries                                   |
| [TESTING](docs/TESTING.md)                       | Reproduce checks                                           |
| [PERFORMANCE](docs/PERFORMANCE.md)               | Interpret local timings                                    |
| [DEPLOYMENT](docs/DEPLOYMENT.md)                 | Operate and recover local HTTPS                            |
| [PROJECT_PLAN](docs/PROJECT_PLAN.md)             | Review agreed scope                                        |
| [DEVELOPMENT_LOG](docs/DEVELOPMENT_LOG.md)       | Check evidence and real setbacks                           |

## Docker operations

Nginx terminates HTTPS, serves the built React bundle and forwards /api/v1 to Express on the private network. The API waits for the migration container and stores records on a named PostgreSQL volume. The rehearsal script provisions a local administrator and writes disposable fixtures. A fresh browser warns about the self-signed localhost certificate. To stop the rehearsal and retain data run `docker compose --env-file .release/local.env -f compose.prod.yml down`. Full instructions and diagram are in [deployment](docs/DEPLOYMENT.md).

Run individual checks with `npm run db:test`, `npm run test:frontend`, and `npm run test:browser` using locally installed Chromium. Apply formatting with `npm run format`.

## License

[MIT License](LICENSE) · Copyright (c) 2026 Dakshexe.
