# Interview guide

[Study index](START_HERE.md) · [Master guide](MASTER_STUDY_GUIDE.md) · [Questions](INTERVIEW_QA.md) · [Source tour](CODE_WALKTHROUGH.md) · [Request traces](REQUEST_FLOWS.md) · [Practice](PRACTICE_EXERCISES.md) · [Schedule](STUDY_PLAN.md) · [Demo](DEMO_SCRIPT.md) · [Résumé](RESUME.md) · [Quick reference](PROJECT_REFERENCE.md)

StockFlow is a JavaScript inventory application for a single stockroom. A manager can receive, issue and recount items while viewers inspect current balances and history. The interesting case is two people issuing the last unit. PostgreSQL orders those writes, and each successful change leaves a movement and an audit event. I can demonstrate the result locally over HTTPS.

Useful explanations from the phase handoffs are consolidated in the master chapters. Choose one story and one counterexample for each interview.

- **Identity** · Chapters 11–12. Trace login and replay, then explain a cross-tab race. Contrast middleware with the locked administrator recheck.
- **Data integrity** · Chapters 7–14. Draw the seven entities. Explain why an archived product still appears in history and why a stale adjustment can pass after offsetting writes.
- **Frontend** · Chapters 15–18. Show the URL, cache key, frozen stock intent and the distinction between a receipt and the latest balance.
- **Operations** · Chapters 19–26. Compare a 503 during a database outage with a live process. Explain what seven matching hashes establish and what they leave untested.

Begin at [frontend/src/main.jsx](../frontend/src/main.jsx) and [backend/src/server.js](../backend/src/server.js). Trace [frontend/src/pages/Movements.jsx](../frontend/src/pages/Movements.jsx) → [backend/src/services/stock.js](../backend/src/services/stock.js) → [backend/src/repositories/stock.js](../backend/src/repositories/stock.js) → [backend/tests/stock.test.js](../backend/tests/stock.test.js).

Phase 10 rerun: 120 backend and 38 frontend tests passed. Backend line coverage was 91.44% and frontend line coverage was 69.20%. See [hosted verification](https://github.com/Dakshexe/stockflow-inventory-management/actions/workflows/ci.yml) for the current run. npm audit returned zero known advisories at this check. Local HTTPS readiness passed and development reconciliation returned zero discrepancies. Phase 9 previously built the Docker images, exercised HTTPS in Chromium and restored all seven tables with matching fingerprints. GitHub Actions runs the verification and packaging jobs. The application is local only.

For earlier setup context and evidence use [development history](DEVELOPMENT_LOG.md). Finish with the [15-minute review](CHEAT_SHEET.md).
