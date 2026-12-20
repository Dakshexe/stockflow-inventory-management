# Start here · StockFlow

Read the [project overview](../README.md), then [master chapters 1–6](MASTER_STUDY_GUIDE.md). Draw the application from memory. Study chapters 7–14 with the source open, then follow a dashboard read and a stock write in chapters 15–19. Use chapters 20–30 to defend the tests and limitations. Cover each answer before speaking and check the source after answering.

Begin at [frontend/src/main.jsx](../frontend/src/main.jsx) and [backend/src/server.js](../backend/src/server.js). Trace [frontend/src/pages/Movements.jsx](../frontend/src/pages/Movements.jsx) → [backend/src/services/stock.js](../backend/src/services/stock.js) → [backend/src/repositories/stock.js](../backend/src/repositories/stock.js) → [backend/tests/stock.test.js](../backend/tests/stock.test.js).

With 15 minutes use the cheat sheet. With three days use the revision section of the study plan. With two weeks complete one daily session and record mistakes. Rehearse the three-minute read-only demo before attempting the longer disposable-data versions.

| Document                                    | Use it to                                                  |
| ------------------------------------------- | ---------------------------------------------------------- |
| [MASTER_STUDY_GUIDE](MASTER_STUDY_GUIDE.md) | Learn fundamentals and trace implementation in 30 chapters |
| [STUDY_PLAN](STUDY_PLAN.md)                 | Schedule fourteen days or three-day revision               |
| [INTERVIEW_GUIDE](INTERVIEW_GUIDE.md)       | Choose a technical narrative                               |
| [INTERVIEW_QA](INTERVIEW_QA.md)             | Answer 150 questions aloud                                 |
| [CODE_WALKTHROUGH](CODE_WALKTHROUGH.md)     | Find declarations, dependencies and consumers              |
| [REQUEST_FLOWS](REQUEST_FLOWS.md)           | Trace 22 requests and operational workflows                |
| [PRACTICE_EXERCISES](PRACTICE_EXERCISES.md) | Solve 30 tasks before checking solutions                   |
| [PROJECT_REFERENCE](PROJECT_REFERENCE.md)   | Look up routes, scripts, side effects and troubleshooting  |
| [CHEAT_SHEET](CHEAT_SHEET.md)               | Revise in fifteen minutes                                  |
| [DEMO_SCRIPT](DEMO_SCRIPT.md)               | Rehearse timed presentations                               |
| [RESUME](RESUME.md)                         | Select evidence-based portfolio wording                    |
| [ARCHITECTURE](ARCHITECTURE.md)             | Compare layers and historical proposals                    |
| [DATABASE_DESIGN](DATABASE_DESIGN.md)       | Inspect relations and constraints                          |
| [API_DOCUMENTATION](API_DOCUMENTATION.md)   | Try HTTP examples                                          |
| [SECURITY](SECURITY.md)                     | Review threat boundaries                                   |
| [TESTING](TESTING.md)                       | Reproduce checks                                           |
| [PERFORMANCE](PERFORMANCE.md)               | Interpret local timings                                    |
| [DEPLOYMENT](DEPLOYMENT.md)                 | Operate and recover local HTTPS                            |
| [PROJECT_PLAN](PROJECT_PLAN.md)             | Review agreed scope                                        |
| [DEVELOPMENT_LOG](DEVELOPMENT_LOG.md)       | Check evidence and real setbacks                           |

## Start locally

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
