# Fifteen-minute revision

## Minutes 0–3

StockFlow is a JavaScript inventory application for a single stockroom. A manager can receive, issue and recount items while viewers inspect current balances and history. The interesting case is two people issuing the last unit. PostgreSQL orders those writes, and each successful change leaves a movement and an audit event. I can demonstrate the result locally over HTTPS.

React → Fetch → Express middleware → services → Prisma → PostgreSQL. Vite builds static assets. Docker Compose puts Nginx in front of the SPA and API. Migrations precede application startup.

User owns identity and permissions. RefreshToken tracks sessions. Category and Supplier classify Product. StockMovement records signed changes. AuditLog records attributed events.

## Minutes 3–8

| Capability                                                                | VIEWER | MANAGER | ADMIN |
| ------------------------------------------------------------------------- | ------ | ------- | ----- |
| Dashboard, reports including CSV, catalog and movement reads, own account | yes    | yes     | yes   |
| Catalog writes and stock operations                                       | no     | yes     | yes   |
| Users, roles, status and audit logs                                       | no     | no      | yes   |

/api/v1 groups include auth, products, categories, suppliers, stock, dashboard, reports, users and audit-logs. Unique SKU, active parents, no direct balance edit, zero before archive.

Login compares a salted bcrypt hash. Access JWT stays in memory. HttpOnly cookie rotates under Web Locks. Replay revokes a family. Server checks current role. Strict Zod shapes, Helmet, exact auth origin, rate limits and parameter binding protect separate boundaries.

A keyed stock request takes an advisory lock, checks for replay, locks the product, reads balance and commits quantity, movement and audit together. A recount checks expected balance. Reuse the original key and frozen intent after uncertainty. Dashboard reads one repeatable snapshot. CSV escapes quotes and neutralizes dangerous text. Admin edits serialize and recheck authority before revoking target sessions.

## Minutes 8–10

Phase 10 rerun: 120 backend and 38 frontend tests passed. Backend line coverage was 91.44% and frontend line coverage was 69.20%. See [hosted verification](https://github.com/Dakshexe/stockflow-inventory-management/actions/workflows/ci.yml) for the current run. npm audit returned zero known advisories at this check. Local HTTPS readiness passed and development reconciliation returned zero discrepancies. Phase 9 previously built the Docker images, exercised HTTPS in Chromium and restored all seven tables with matching fingerprints. GitHub Actions runs the verification and packaging jobs. The application is local only.

One location, INR and current unit costs. Single-process throttling, shared proxy quota and a 5,000-row export cap. Retry intent is held in browser memory. Local measurements establish neither production capacity nor complete security or accessibility. No public hosting.

Use npm start and npm run dev:frontend in separate terminals after [setup](PROJECT_REFERENCE.md). Run npm run coverage:backend then npm run coverage:frontend.

## Minutes 10–15

- Why a layered monolith?
- What does replay indicate?
- How does demotion take effect?
- How can archive and assignment race?
- Why lock before reading the balance?
- What shows correct contention handling?
- Why avoid automatic retry after a lost response?
- How is current valuation calculated?
- Is ordinary CSV quoting enough for formulas?
- What validates a restored copy?

[Study index](START_HERE.md) · [Master guide](MASTER_STUDY_GUIDE.md) · [Questions](INTERVIEW_QA.md) · [Source tour](CODE_WALKTHROUGH.md) · [Request traces](REQUEST_FLOWS.md) · [Practice](PRACTICE_EXERCISES.md) · [Schedule](STUDY_PLAN.md) · [Demo](DEMO_SCRIPT.md) · [Résumé](RESUME.md) · [Quick reference](PROJECT_REFERENCE.md)
