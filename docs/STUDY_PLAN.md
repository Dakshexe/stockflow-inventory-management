# Fourteen two-hour sessions

[Study index](START_HERE.md) · [Master guide](MASTER_STUDY_GUIDE.md) · [Questions](INTERVIEW_QA.md) · [Source tour](CODE_WALKTHROUGH.md) · [Request traces](REQUEST_FLOWS.md) · [Practice](PRACTICE_EXERCISES.md) · [Schedule](STUDY_PLAN.md) · [Demo](DEMO_SCRIPT.md) · [Résumé](RESUME.md) · [Quick reference](PROJECT_REFERENCE.md)

Each day read the numbered master chapters selectively for 35 minutes, trace source for 25, practice for 40, answer aloud for 15 and score yourself for five. Pass when you can perform the last task without notes. Otherwise repeat that task tomorrow.

## Day 1. Explain architecture

Chapters 1–3, 5–6. Inspect [backend/src/server.js](../backend/src/server.js). Exercises 1. Why one backend? Self-check — Draw three tiers.

## Day 2. Read JavaScript

Chapters 4. Inspect [backend/src/services/stock.js](../backend/src/services/stock.js). Exercises 2–3. When can requests overlap? Self-check — Predict a missing timestamp.

## Day 3. Trace React rendering

Chapters 15. Inspect [frontend/src/routes/App.jsx](../frontend/src/routes/App.jsx). Exercises 4–5. What causes rendering? Self-check — Distinguish empty from pending.

## Day 4. Connect forms, routes and cache

Chapters 16. Inspect [frontend/src/pages/Auth.jsx](../frontend/src/pages/Auth.jsx). Exercises 6–8. What gets invalidated? Self-check — Restore a URL filter.

## Day 5. Follow Express and REST

Chapters 10. Inspect [backend/src/app.js](../backend/src/app.js). Exercises 9, 18. Where is a 403 generated? Self-check — Trace a request ID.

## Day 6. Read PostgreSQL and Prisma

Chapters 7–9. Inspect [backend/prisma/schema.prisma](../backend/prisma/schema.prisma). Exercises 14–15. Why use a foreign key? Self-check — Write the join.

## Day 7. Check identity and authority

Chapters 11–12. Inspect [backend/src/middleware/auth.js](../backend/src/middleware/auth.js). Exercises 10. What does replay revoke? Self-check — Draw rotation.

## Day 8. Extend CRUD safely

Chapters 13. Inspect [backend/src/validators/stock.js](../backend/src/validators/stock.js). Exercises 11–13. Why validate parents twice? Self-check — Reject unsafe input.

## Day 9. Protect stock

Chapters 14. Inspect [backend/src/repositories/stock.js](../backend/src/repositories/stock.js). Exercises 21–24. When is retry safe? Self-check — Prove one commit.

## Day 10. Explain analytics and administration

Chapters 17–19. Inspect [backend/src/repositories/analytics.js](../backend/src/repositories/analytics.js). Exercises 19–20, 25. Why use a snapshot? Self-check — Explain competing demotions.

## Day 11. Test security boundaries

Chapters 20–21. Inspect [backend/tests/stock.test.js](../backend/tests/stock.test.js). Exercises 16–17. What can coverage miss? Self-check — Show denied write.

## Day 12. Review performance and packaging

Chapters 22–25. Inspect [backend/scripts/performance.js](../backend/scripts/performance.js). Exercises 26–29. Why a sequential scan? Self-check — Trace release gates.

## Day 13. Walk source and rehearse recovery

Chapters 26–28. Inspect [deploy/restore-check.js](../deploy/restore-check.js). Exercises 30. How do you verify a restore? Self-check — Compare ledger and fingerprints.

## Day 14. Present and defend

Chapters 29–30. Inspect [backend/src/server.js](../backend/src/server.js). Exercises 1, 22. Which decisions were yours? Self-check — Give ten-minute demo.

## Three-day revision

1. Draw the architecture, schema and login flow (60 min). Trace a catalog edit and answer questions 1–40 selectively (60 min).
2. Spend 60 minutes on stock races and retries, 30 on reports and roles and 30 defending test evidence.
3. Spend 30 minutes on Docker and recovery, 30 reviewing your résumé and limitations, 45 on two timed demos with follow-ups and 15 on the cheat sheet.
