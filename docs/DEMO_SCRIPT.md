# Interview demonstration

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

## Prepare privately

Check `curl.exe --cacert .release/tls/cert.pem https://localhost:18443/api/v1/health` from the project root. Expect ready true. For a rehearsal created with deploy/rehearse.js use the operator identity specified in that script and the existing private password file under the project’s .release directory. A relative path from the home directory will fail. Never rerun provisioning to recover a password. Hide terminals containing secrets. Use the disposable rehearsal database for writes. Prepare a unique SKU, an active supplier and category, and separate browser profiles for roles. Public registration creates a viewer. Use an existing administrator to promote a separate account if needed. Never display a password. Keep the [screenshots](../README.md) open and have coverage summaries ready.

## Three minutes

0–1: Sign in and show current KPIs. Say “The date filter changes movement history.” 1–2: Find a pre-staged SKU and show its balance and ledger. 2–3: Export its filtered report and show the read-only viewer. Expect “Where is access checked?” Open middleware/auth.js.

## Five minutes

Use the first three minutes, then sign back in as manager, choose a disposable zero-balance item and receive three units and issue two. Try issuing two more. Explain that the second issue would make the balance negative. Show the single successful issue and the unchanged final unit. Open audit detail. Expect “What if the response disappears?” Explain the retry UUID.

## Ten minutes

0–2: Show Compose status, login and dashboard. 2–4: Create a zero-stock product, edit its description, search its SKU and filter by category. 4–6: Receive three, issue two, attempt two more and inspect history. 6–7: Recount the remaining unit to zero only on this disposable item, archive it and show retained history. 7–8: Filter movement reports and download CSV. 8–9: Compare viewer navigation and admin audit access. 9–10: Show stock.test.js and explain why counting one movement proves more than checking HTTP 200.

## If the app is unavailable

Use dashboard-desktop.png, products-desktop.png, reports.png and audit-logs.png from output/playwright in that order. Identify them as earlier isolated captures. Draw the lock sequence from chapter 14 and explain how to reproduce it.
