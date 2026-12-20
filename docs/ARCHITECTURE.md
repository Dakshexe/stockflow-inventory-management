# StockFlow architecture

The release uses two Docker networks. Nginx shares ingress with Express; PostgreSQL and the one-shot migrator share a private database network with Express. Only the Nginx TLS listener maps to loopback. See [deployment](DEPLOYMENT.md).

Phase 8 adds server-owned request IDs, structured completion/error events, no-store responses, a React render boundary and a 30-second deadline on non-auth requests. Auth cookie exchanges retain the Web Lock until completion. Readiness and liveness are independent.

## Phase 7 implementation

[analytics.js](../backend/src/repositories/analytics.js) aggregates active inventory with PostgreSQL and reads historical movements in the same repeatable-read snapshot. Reports share parameterized filter fragments across count, valuation, page retrieval and bounded export. [insights.js](../backend/src/routes/insights.js) handles request validation, authorization and response serialization. Admin projections and atomic mutations live in [administration.js](../backend/src/repositories/administration.js). Login and rotation coordinate with target-account changes using row locks.

React route modules use the existing session-aware request client and TanStack Query. CSV uses the same single-flight recovery as JSON. Recharts loads on /dashboard. Reports share their filters between URL, query key, display and download. Logout clears the QueryClient. The backend validates every privileged request. The [interview guide](INTERVIEW_GUIDE.md) traces database and browser consistency boundaries.

## Implemented frontend boundary

frontend/src/main.jsx mounts BrowserRouter, QueryClientProvider and SessionProvider. routes/App.jsx loads auth and inventory pages on demand. Shell owns navigation and theme controls; auth context owns the verified user and bootstrap state. API modules for auth/products/categories/suppliers/stock delegate to the Fetch transport in api/client.js. Web Locks serialize refresh, login and logout across the app's origin. The storage event carries a non-secret session revision to other tabs; the access JWT stays in a closure. See the [session and inventory sequences](MASTER_STUDY_GUIDE.md#chapter-15).

hooks/data.js defines query keys, a 20-second freshness window, signal-aware list/detail queries and invalidation. Filters live in URLSearchParams; edits and stock drafts stay local to their forms. A successful inventory mutation invalidates products and movement history, along with related directory queries. StockForm updates from the committed result, then refetches. An uncertain intent is held in tab memory by actor, product and operation until resolved or cleared by an auth reset. The UI has no direct database access. No backend or schema changes were required.

## Inventory transaction boundary

The stock router in backend/src/routes/stock.js runs authenticate, the appropriate read/stock permission and strict Zod validation before calling changeStock. The service in backend/src/services/stock.js takes the optional request-key lock and the existing product lock in that order. It calculates balances under that lock. append in backend/src/repositories/stock.js uses the caller's transaction client for the balance, movement and audit writes. The router responds only after commit. Phase 5 uses /stock/in, /stock/out, /stock/adjust and /stock/movements in place of the early /movements proposal. Product creation continues to start at zero.

## Catalog request path

app.js mounts three instances of catalogRouter. Middleware authenticates, authorizes and validates bodies. catalogController validates IDs/query parameters and maps HTTP to service calls. services/catalog.js owns archive, reference and audit transaction rules. repositories/catalog.js limits field selection, issues parameterized locks and builds relational Prisma queries. Repeatable-read listing keeps count and page consistent for one response. See the [two request walkthroughs](MASTER_STUDY_GUIDE.md#chapter-13).

## Implemented authentication path

```mermaid
flowchart LR
Client --> Helmet --> CORS --> JSON --> Cookies --> Router
Router --> Origin --> Limiter --> Zod --> Controller --> Service
Service --> Repository --> PostgreSQL
Router --> BearerVerification --> LiveAccountAndFamily --> Me
```

server.js owns the listener and drains connections on SIGINT/SIGTERM before disconnecting Prisma. app.js constructs Express for both production and Supertest. services/auth.js owns transactions. repositories/auth.js selects public fields, records audits and locks a session family. The auth router checks unsafe origins and limits requests. Routes for future resources can compose authenticate and authorize(permission). See [the actual session contract](API_DOCUMENTATION.md).

Phase 2 implements the PostgreSQL and Prisma layers and a shared INR formatter. The HTTP and React pathways below are proposed for later gates.

## Implemented path

`backend/prisma/seed.js` → `seedDemo` → Prisma interactive transaction → `recordSeedMovement` → PostgreSQL. The seed and each stock write use the transaction client. A pool configured in backend/src/config/database.js reuses at most five connections per process; scripts disconnect when finished. backend/prisma.config.js points the CLI at the same environment and migration history. SQL tests open separate connections to verify that one holder's row lock really excludes another writer.

The environment loader reads the root development .env, while production reads injected values. The Compose container persists to stockflow_pgdata. Development and test have separate databases on that instance. Node 24 runs the generated Prisma client directly. Its ignored .ts files are generator output; handwritten code is ESM JavaScript and needs no compilation. frontend/src/utils/currency.js provides formatCurrency for display, with INR and Indian digit grouping. The SQL valuation uses current unit cost and exact decimal arithmetic.

```mermaid
flowchart LR
  Page[React page and form] --> Client[Query or mutation / API client]
  Client --> Route[Express router and middleware]
  Route --> Controller
  Controller --> Service
  Service --> Repository
  Repository --> Prisma
  Prisma --> DB[(PostgreSQL)]
```

## Historical design notes

The following records earlier proposals. For implemented behavior see [current reference](PROJECT_REFERENCE.md) and [request flows](REQUEST_FLOWS.md).

### Boundaries

One Express process will serve all business domains. A single database transaction can therefore cover balances, movements and audit writes. Code ownership is split by layer and domain inside that process. The React build is a separate static artifact. This structure supports one deployment of the API and an independent browser build without requiring network calls between inventory and catalog services.

| Directory                                     | Responsibility                                                                 | Example in the proposed stock-out flow                                              |
| --------------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| frontend/src/pages, routes                    | Compose screens, route parameters and access-aware navigation                  | Open the stock form for an active product                                           |
| frontend/src/features, components             | Feature interactions and reusable accessible widgets                           | Edit quantity in a labeled field and confirm                                        |
| frontend/src/hooks, api                       | Query keys, requests, retries and mutation invalidation                        | Submit once, then invalidate product, movement and dashboard queries on success     |
| frontend/src/context, utils                   | Session/theme context and small pure presentation helpers                      | Supply current role; format the returned quantity                                   |
| backend/src/routes, middleware                | Match verb/path; apply origin, identity, role, logging and error controls      | Require a manager or admin                                                          |
| backend/src/validators, controllers           | Validate input with strict Zod schemas and translate HTTP to service arguments | Parse product ID, quantity and reason; take actor ID from the authenticated request |
| backend/src/services                          | Make domain decisions and own transaction boundaries                           | Reject an issue greater than the locked balance                                     |
| backend/src/repositories                      | Run constrained queries and accept a transaction client for related operations | Read the locked row, update quantity, insert movement and audit event               |
| backend/src/config, utils                     | Validate environment at startup; share infrastructure and error formatting     | Refuse missing secrets; map a stock conflict to 409                                 |
| backend/prisma, backend/tests, frontend/tests | Schema, migrations, seed and repeatable verification                           | Check the final balance and movement count after two simultaneous requests          |

## Trace a proposed operation

A manager issues three units from a balance of five. React Hook Form collects the reason and quantity. The client validates for fast feedback, then sends an authenticated POST. Express verifies identity, loads current role, validates the payload and calls the service. The service locks the product row inside a Prisma interactive transaction, reads five, computes two and writes the balance and a movement carrying both numbers. An exception rolls back the unit of work. Only after commit does the controller return 201. The browser refreshes dependent query keys and announces success. A second request for three units must see two and receive a conflict.

## Identity and deployment

The implemented access JWT travels in the Authorization header. The opaque rotating cookie is restricted to /api/v1/auth. Each protected request verifies account status, current role and session family in PostgreSQL. Production requires HTTPS and a trusted origin.

## Browser behavior

The dashboard should lead with stock exceptions and valuation. Catalog lists use URL-backed filters, pagination and sort so back/forward navigation preserves context. TanStack Query owns remote state; form state stays local. Use responsive tables with headers, focus-managed dialogs, a collapsible sidebar, keyboard-operable controls and persisted theme. Loading, empty, permission-denied and fetch-failure states each have distinct messages. Render chart totals as accessible text as well. Decimal strings from the server are formatted only for display.

## Trade-offs

Row locking serializes changes to a popular SKU, while other products can move independently. Offset pagination is simple and supports page numbers, though large offsets cost more and concurrent inserts can shift pages. Archiving preserves joins and consumes more storage. Start with live database aggregates; consider summary tables or caching only after measuring the real queries. A queue, distributed transactions and separate services would add operational work for the current scope.
