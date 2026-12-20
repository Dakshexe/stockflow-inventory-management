# Local environment and delivery plan

## Phase 9 · packaged release

Use Docker Engine with Linux containers, Compose v2, Node 24 and OpenSSL. The production-like stack is isolated by project name stockflow-release. Only Nginx publishes a loopback port. Docker DNS resolves api and postgres on their respective networks. The browser uses the relative /api/v1 path on the same origin. Express keeps trust proxy off: forwarded headers cannot choose a client's limiter identity, and clients behind Nginx share the auth quota. Nginx replaces incoming forwarding headers and terminates TLS. Keep one API instance. The PostgreSQL container's private network and independent volume protect it from accidental development resets.

```mermaid
flowchart LR
 Browser -->|HTTPS 18443| Nginx
 Nginx -->|private HTTP 3000| Express
 Express -->|private 5432| PostgreSQL
 PostgreSQL --> Volume
 Migrator --> PostgreSQL
```

### Local rehearsal (PowerShell or Linux)

Run from the repository root. Use the first command only for a fresh rehearsal. Existing .release credentials and keys are private and must persist. Windows users may need OpenSSL on PATH. The repository includes its own minimal openssl.cnf.

```sh
node deploy/init-local.js
docker compose --env-file .release/local.env -f compose.prod.yml config --quiet
docker compose --env-file .release/local.env -f compose.prod.yml up -d --build
node deploy/rehearse.js
node deploy/browser.js
node deploy/restore-check.js
```

Open https://localhost:18443. The self-signed localhost certificate prompts ordinary browsers. The HTTP verifier trusts the generated certificate; the disposable Chromium profile pins its public key. Neither changes machine trust. The rehearsal creates a disposable operator with a random password in .release/rehearsal-password. It creates catalog, stock and audit history on every run. Keep this script and account local. `docker compose --env-file .release/local.env -f compose.prod.yml down` stops the rehearsal and retains the volume.

### Production configuration and provisioning

Copy .env.production.example to a private operator-controlled file. Generate distinct 32-byte hex values using node:crypto randomBytes(32). Set WAREHOUSE_PASSWORD and RELEASE_JWT_KEY once and store them in a secret manager. RELEASE_ORIGIN is the exact canonical HTTPS origin without a trailing slash. RELEASE_PORT defaults to 18443 on loopback. Put the matching certificate chain in .release/tls/cert.pem and restrict its key.pem to the operator. For an approved public release, configure the external ingress, domain, certificate renewal and firewall explicitly. Private networks carry API and database traffic. APP_ORIGIN, JWT_SECRET, DATABASE_URL and NODE_ENV=production are injected by Compose. PORT is fixed at 3000 for the health check. Logging is structured with bounded rotation; the pool is five connections, request limit 16 KiB and auth limit 60/minute per socket IP. Changing POSTGRES_PASSWORD on an initialized volume requires coordinated DB role password rotation. The self-hosted warehouse role owns the database and is also its initial cluster superuser; separate a least-privileged runtime role and migration credentials before a public multi-user installation.

For an actual first administrator, pass the validated name/email with -e ADMIN_NAME and -e ADMIN_EMAIL to `docker compose ... exec -T api node backend/scripts/bootstrap.js`. Supply the password via standard input from a secret manager; keep the value out of shell history. For example, in PowerShell:

```powershell
$c = Get-Credential -Message 'First administrator email and new password'
$c.GetNetworkCredential().Password | docker compose --env-file .release/local.env -f compose.prod.yml exec -T -e "ADMIN_EMAIL=$($c.UserName)" -e "ADMIN_NAME=Warehouse administrator" api node backend/scripts/bootstrap.js
```

The script takes the same transaction lock as admin updates, rejects existing administrators and demo-seeded databases, and commits the bcrypt hash and audit together. Only operators with container execution privileges can invoke it. Restrict Docker access after provisioning. Public registration still creates viewers.

### Release and recovery

Open a pull request, review CI and both image builds, merge to main, tag the approved commit and record the commit, image digests, architecture and migration version in the release. CI never publishes images or deploys. Build/promotion to a registry or host requires separate approval. Take an encrypted off-host backup before migration. The one-shot migrate service runs prisma migrate deploy and must exit successfully before the API starts. Restart policies recover exited services; Compose dependency checks only gate startup. Probe /api/v1/live and /api/v1/health after startup, and exercise login, dashboard and logout. Inspect compose ps and logs using request IDs. If migration fails, inspect its logs and migration state, repair the specific cause, then rerun the migration service. Avoid reset. Roll back application images by digest only if the schema is still compatible; otherwise roll forward or restore to a new database and validate before cutover. Recreate Nginx if an upstream replacement changes its Docker IP.

```sh
docker compose --env-file .release/local.env -f compose.prod.yml run --rm --no-deps migrate
docker compose --env-file .release/local.env -f compose.prod.yml exec -T postgres pg_dump -Fc -U warehouse -d warehouse -f /tmp/warehouse.dump
docker compose --env-file .release/local.env -f compose.prod.yml cp postgres:/tmp/warehouse.dump .release/warehouse.dump
```

Store an encrypted copy off-host with restricted access before removing staging files. Volume persistence protects restarts; it does not recover from host loss or a mistaken write. Proposed small-demo targets are 24-hour RPO (daily dumps) and four-hour RTO, pending a timed off-host drill. Retain seven daily and four weekly backups and test recovery monthly. deploy/restore-check.js creates a unique empty database, uses pg_restore --exit-on-error, compares all seven full-table fingerprints and runs verify-ledger.sql before removing its own disposable restore target.

### Hosting decision

For a short student demonstration, the verified local stack and screenshots have zero hosting cost. For an always-on Compose demo, a DigitalOcean Basic VPS with 2 GiB RAM and one vCPU lists at $12/month; weekly percentage-based backups add $2.40, excluding tax, domain and independent dump storage. Build images off-host within that memory budget. The operator owns patches, TLS and restores. [Droplet pricing](https://www.digitalocean.com/pricing/droplets)

Render offers managed Docker web services, TLS, custom domains, environment secrets and a separate managed PostgreSQL service. Its free web tier sleeps after 15 idle minutes; the free 1 GB database expires after 30 days and has no backups. A split deployment can put Vite assets on its free static host but needs same-origin API routing or a deliberate cookie/CORS redesign. Verify paid compute, storage and backup pricing before purchase. Prefer the VPS for a persistent demo of this specific Compose deployment. Start public visitors as viewers with synthetic data; keep administrator access private and use screenshots for admin features. [Render pricing](https://render.com/pricing) · [Free service limits](https://render.com/docs/free)

Phase 8 readiness gate: inject NODE_ENV=production, an exact HTTPS APP_ORIGIN, separate DATABASE_URL and a secret generated from 32 random bytes encoded as 64 hexadecimal characters. Remove DEMO_PASSWORD. Reject the development seed marker. Terminate TLS, serve Helmet-equivalent headers on static assets, establish a trusted proxy policy, provision the first administrator, verify backups and test restore before deployment. /api/v1/live checks process liveness and /api/v1/health checks database readiness. Correlate failed requests using X-Request-ID. The existing local API keeps its previously loaded code until the operator restarts it.

## Phase 7 runtime

Use the existing PostgreSQL volume and port 55432. Phase 7 adds Recharts to the frontend lockfile and requires no migration or new environment variables. Run npm ci and npm run build. Serve the Vite assets with route fallback and keep /api/v1 on the API origin described below. The CSV endpoint buffers up to 5,000 filtered rows per request. Use the isolated Chromium workflow in [TESTING](TESTING.md) to exercise login, downloads and privileged account changes. Deployment remains a later phase.

## React development and production build

Use the two-terminal PowerShell startup in [README](../README.md). Vite uses localhost:5173 (strict port) and proxies /api to localhost:3000. APP_ORIGIN must exactly match the frontend origin. Keep .env with server secrets at the repository root. frontend/.env.example contains only VITE_API_BASE. Vite's public variables are bundled into downloaded JavaScript.

Run `npm run build` to generate frontend/dist. Production hosting must serve those static files, send client-side routes to index.html, and forward /api to Express before applying that fallback. Use HTTPS, NODE_ENV=production, a persistent strong JWT secret and the one canonical frontend origin. The Vite development proxy is not part of the assets. `npm run preview -w @stockflow/frontend` previews assets on a separate origin; configure backend origin and routing before testing authentication there. Web Locks require a compatible secure context (localhost is supported). Without locks, users must sign in interactively when their memory token expires or they reload. Deployment provisioning, CI and application containers are later gates.

## Authentication server

Start with `npm start` from the root after installing dependencies and generating the Prisma client. Default port 3000, allowed development origin http://localhost:5173. For production inject NODE_ENV=production, DATABASE_URL, JWT_SECRET (at least 32 characters of cryptographically random material), APP_ORIGIN (one exact HTTPS origin), and optionally PORT, ACCESS_TTL_SECONDS (default 900) and REFRESH_TTL_SECONDS (default 604800). Never prefix secrets with VITE_. Local development and tests can use a per-process signing key. Configure a shared persistent key before deploying multiple processes. Expose health at /api/v1/health and terminate TLS at the trusted ingress. The current limiter uses the socket IP, so behind a proxy clients can share a quota.

## Phase 1

Run the setup and verification commands in [README](../README.md). The root npm lockfile pins the shared tools and workspace links. Node 24.21.0 and npm 11.19.0 were observed in this workspace. No database credentials are required for these checks.

## Running development database

compose.yaml uses postgres:18-alpine with a named volume at /var/lib/postgresql, a loopback-only published port (55432 by default) and a pg_isready health check. The stockflow project has its own volume and network. backend/prisma/init-test-db.sql creates a separate stockflow_test database when a new volume is initialized. Development uses stockflow_dev. Never use the local Compose database owner as a production application credential.

Run `npm ci` then `npm run db:setup`. Root .env.example lists the inputs. db:env generates random credentials in an ignored root .env and preserves existing files. Keep that file private. For a custom port, update POSTGRES_PORT and both URLs together before startup. Deployment mode must set NODE_ENV=production and supply its own DATABASE_URL. Production skips the root .env loader and demo writers reject production mode. Replacing .env by itself does not rotate credentials in a persistent database. Auth server settings are documented above.

Use `npm run db:migrate` to apply committed SQL, `npm run db:status` to see pending work and `npm run db:generate` after schema changes. To author a migration, work against a dedicated local development DB, run `npm exec -w @stockflow/backend -- prisma migrate dev --create-only --name descriptive_name`, review the SQL and any custom checks, then deploy. Stop if the CLI proposes a reset. Use a new migration for changes to applied SQL.

## If Docker or PostgreSQL is unreachable

1. Run `docker context ls` and `docker version`. Look for a Server version. A missing dockerDesktopLinuxEngine pipe on Windows usually means the Linux engine has not started. Open Docker Desktop, wait for the engine, select the desktop-linux context if needed and retry.
2. A permission-denied pipe needs a permitted session. During Phase 2 a permitted check returned Docker Server 29.9.3 without a daemon restart. Keep the named-pipe access controls in place.
3. Run `docker compose ps` and `docker compose logs --tail 40 postgres`. Wait for healthy, then use `docker compose exec -T postgres psql -U stockflow -d stockflow_dev -c 'SELECT 1'`. The container includes psql. If this works but host-side Prisma fails, check loopback access, port and matching local credentials.
4. If stockflow_test is missing in an existing volume, inspect databases with `docker compose exec -T postgres psql -U stockflow -d stockflow_dev -c '\l'`. After confirming it is absent, create only it with `docker compose exec -T postgres createdb -U stockflow stockflow_test`. Re-run db:test. Retain the existing volume.
5. `docker compose stop` preserves the volume. Backups require a separate copy and a tested restore. Local development DB checks cannot establish production readiness.

## Historical design notes

The following records earlier proposals. For implemented behavior see [current reference](PROJECT_REFERENCE.md) and [request flows](REQUEST_FLOWS.md).

### Planned operator sequence

1. Build from the repository root with the lockfile, install workspace dependencies and generate Prisma Client. Validate migrations on a disposable PostgreSQL service.
2. In development, create a reviewed migration from schema changes and commit its SQL. Review database CHECK constraints and indexes that the schema alone cannot express. Seed realistic catalog rows, a demo account and opening movements using the transaction rules.
3. In CI, install with npm ci, run lint and formatting checks, generate the client, apply committed migrations to a fresh PostgreSQL service, execute API and frontend suites and build the Vite assets and containers.
4. Build separate backend and frontend images. Serve Vite assets from a static web server with SPA fallback. Route /api to Express ahead of that fallback. Terminate TLS and limit trusted proxies to the actual ingress.
5. Back up persistent data, test restore and check compatibility. Run committed production migrations once as a release job using Prisma migrate deploy before shifting traffic to compatible API instances. Use a named database volume locally and durable storage with backups in production.
6. Probe /api/v1/health. Verify login, a permitted catalog read and the app's response to an unauthorized write. Watch for migration errors and redact authorization data from logs. Roll back application code only when compatible with the deployed schema; handle incompatible data changes through a reviewed recovery plan.

The database migration and seed commands above are live. Application container builds, CI and production rollout remain Phase 9 work. No external deployment has occurred.
