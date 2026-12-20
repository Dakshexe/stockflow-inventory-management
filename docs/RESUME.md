# StockFlow · Full-stack inventory management

StockFlow is a JavaScript inventory application for a single stockroom. A manager can receive, issue and recount items while viewers inspect current balances and history. The interesting case is two people issuing the last unit. PostgreSQL orders those writes, and each successful change leaves a movement and an audit event. I can demonstrate the result locally over HTTPS.

JavaScript, React, Node.js, Express, PostgreSQL, Prisma, Docker, Vitest and Playwright. Use the following project bullets only for work you can demonstrate. Describe Codex assistance and your own decisions honestly.

## Three bullets

- Built a React and Express inventory application with PostgreSQL, role-based access, searchable catalogs and downloadable valuation and movement reports.
- Implemented transactional stock updates with row locks, actor-scoped retry keys and an audit trail, including tests for concurrent issues and rollback.
- Verified 158 automated tests and rehearsed a local HTTPS deployment with Docker Compose, Nginx and a PostgreSQL restore check across seven tables.

## Concise version

- Developed a role-aware React inventory workspace with authenticated Express APIs and PostgreSQL reporting.
- Tested concurrent stock changes and verified a local Docker release over HTTPS.

## Backend emphasis

- Used PostgreSQL transactions to commit balances, ledger entries and mandatory audits together.
- Tested refresh rotation, session revocation and overlapping administrator changes with Supertest and PostgreSQL.

## Full-stack emphasis

- Connected React forms, URL filters and TanStack Query to validated, paginated Express routes.
- Added safe stock retries and responsive analytics with filtered CSV exports.

## GitHub description

PERN inventory workspace with a transactional ledger, role-aware controls and local HTTPS packaging.

## LinkedIn

I used Codex to help develop StockFlow and explored how database locking and browser retries interact. My demo follows a stock issue from a React form to a committed PostgreSQL movement.

## Portfolio

Follow the last unit through two competing requests, inspect the surviving movement and compare the report with the resulting balance. The project includes a local deployment rehearsal and reproducible integration tests.

## Two-minute technical introduction

StockFlow manages one stockroom. A manager can receive, issue or recount a product, and a viewer can follow its history. The React client sends validated data to Express, where the server checks the account and its current permissions. PostgreSQL keeps the balance and movement ledger consistent.

Consider two managers issuing the last unit. The first transaction locks the product, reads its balance and commits the new quantity, movement and audit entry together. The waiting transaction then reads zero and rejects the second issue. If the response to the first manager is lost, the client can resend the same intent with its original key and retrieve the committed movement. A separate reconciliation query checks the ledger against current balances.

For a demonstration I trace that operation through the form, service and PostgreSQL integration test. I then show valuation at current unit cost and the local Docker deployment. I used Codex as a development aid and can identify the decisions and tests I personally reviewed.

Repository: [StockFlow on GitHub](https://github.com/Dakshexe/stockflow-inventory-management).
