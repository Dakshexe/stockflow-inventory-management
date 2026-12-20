# StockFlow from first request to recovery

[Study index](START_HERE.md) · [Master guide](MASTER_STUDY_GUIDE.md) · [Questions](INTERVIEW_QA.md) · [Source tour](CODE_WALKTHROUGH.md) · [Request traces](REQUEST_FLOWS.md) · [Practice](PRACTICE_EXERCISES.md) · [Schedule](STUDY_PLAN.md) · [Demo](DEMO_SCRIPT.md) · [Résumé](RESUME.md) · [Quick reference](PROJECT_REFERENCE.md)

- [1. Project introduction](#chapter-1)
- [2. Full-stack fundamentals](#chapter-2)
- [3. Technology stack](#chapter-3)
- [4. Essential JavaScript](#chapter-4)
- [5. Repository map](#chapter-5)
- [6. Application architecture](#chapter-6)
- [7. PostgreSQL fundamentals](#chapter-7)
- [8. Seven models](#chapter-8)
- [9. Prisma ORM](#chapter-9)
- [10. Express and HTTP](#chapter-10)
- [11. Authentication and sessions](#chapter-11)
- [12. Role-based access](#chapter-12)
- [13. Catalog CRUD](#chapter-13)
- [14. Inventory transaction engine](#chapter-14)
- [15. React frontend](#chapter-15)
- [16. Server state and Fetch](#chapter-16)
- [17. Dashboard analytics](#chapter-17)
- [18. Reports and CSV](#chapter-18)
- [19. Audit and administration](#chapter-19)
- [20. Security](#chapter-20)
- [21. Testing](#chapter-21)
- [22. Performance](#chapter-22)
- [23. Docker and local deployment](#chapter-23)
- [24. CI and operations](#chapter-24)
- [25. Backup and restoration](#chapter-25)
- [26. Real development challenges](#chapter-26)
- [27. Design trade-offs](#chapter-27)
- [28. Future improvements only](#chapter-28)
- [29. Project presentation](#chapter-29)
- [30. Final revision](#chapter-30)

<a id="chapter-1"></a>

## Chapter 1. Project introduction

StockFlow is a JavaScript inventory application for a single stockroom. A manager can receive, issue and recount items while viewers inspect current balances and history. The interesting case is two people issuing the last unit. PostgreSQL orders those writes, and each successful change leaves a movement and an audit event. I can demonstrate the result locally over HTTPS.

Imagine a storekeeper counting twelve cables while a colleague dispatches two. An editable balance could erase the dispatch. Separate descriptive edits from receipts, issues and counts. Search, reports and exports are features. Atomicity, bounded responses, keyboard access and recovery are quality requirements. Scope is one location and INR at current cost. Practice predicting both commit orders before chapter 14.

<a id="chapter-2"></a>

## Chapter 2. Full-stack fundamentals

The browser client renders the React frontend. The Node server listens for HTTP requests. Its backend enforces rules through an API, an agreed set of operations. PostgreSQL stores durable data. These presentation, application and data tiers can share a laptop.

```mermaid
flowchart LR
 Browser --> React -->|Fetch| Express --> Prisma --> PostgreSQL
 Nginx -->|static assets| Browser
 Nginx -->|/api/v1| Express
```

REST organizes HTTP around resources. GET reads, POST creates or commands, PATCH edits fields and DELETE archives here. Headers describe identity and representation. Bodies carry JSON, a text format for objects, arrays and primitive values. Cookies are browser-managed values sent according to host, path and security rules.

```http
GET /api/v1/products?page=1 HTTP/1.1
Authorization: Bearer <access token>
Accept: application/json
```

Authentication establishes identity. Authorization determines permissions. 200 returns success data, 201 indicates creation, 204 has no body, 400 rejects input, 401 requires identity, 403 refuses access, 404 means missing, 409 indicates conflict, 429 throttles and 503 signals unavailability. GET /api/v1/health when ready returns

```json
{ "data": { "ready": true } }
```

<a id="chapter-3"></a>

## Chapter 3. Technology stack

Use the last column as an oral test. Alternatives are educational comparisons. Check [frontend/package.json](../frontend/package.json) and [backend/package.json](../backend/package.json).

| Tool                                 | Mechanism and benefit                                        | Cost and alternative                                           | Question                       |
| ------------------------------------ | ------------------------------------------------------------ | -------------------------------------------------------------- | ------------------------------ |
| JavaScript                           | ES modules across browser and server                         | Runtime errors need tests. TypeScript adds tooling             | Why validate JSON?             |
| React                                | Components render catalog from state                         | Render lifecycle versus manual DOM updates                     | What triggers rendering?       |
| Vite                                 | Serves modules and bundles main.jsx                          | Fixed public build variables. Webpack needs configuration      | Where can secrets live?        |
| Tailwind CSS                         | Responsive utility classes                                   | Long class strings versus maintaining CSS selectors            | How does layout change?        |
| Radix Dialog and Slot                | Dialog primitives and button composition                     | Still test focus. Custom dialogs need keyboard handling        | Where should focus return?     |
| Lucide, CVA, clsx and tailwind-merge | Icons and conditional button styles with conflict resolution | Requires conventions. Manual strings risk conflicts            | How do icons get names?        |
| React Router                         | URL segments select pages                                    | Needs SPA fallback unlike server routes                        | What happens on reload?        |
| TanStack Query                       | Keyed response caching in hooks/data.js                      | Invalidation required. Manual effects repeat race handling     | What belongs in keys?          |
| React Hook Form                      | Registers fields and validates submissions                   | Adapters versus per-field state wiring                         | Who owns errors?               |
| Zod                                  | Parses bounded input shapes                                  | Runtime work versus scattered checks                           | How is role injection blocked? |
| Node.js                              | Event loop handles pending I/O                               | CPU work stalls callbacks. Other runtimes change tooling       | Can requests overlap?          |
| Express                              | Ordered middleware dispatches routes                         | Manual composition versus Nest conventions                     | Why put errors last?           |
| PostgreSQL                           | Relations and locks protect stock                            | Server administration. Document stores change join design      | What waits on contention?      |
| Prisma                               | Generated model methods                                      | Locks need SQL. Direct pg needs manual mapping                 | Why use tx?                    |
| bcrypt                               | Salted costly password verification                          | CPU cost. Argon2 changes hash handling                         | Why compare?                   |
| JWT                                  | Signed access claims                                         | Revocation needs state. Opaque sessions rely on lookup alone   | What is visible?               |
| Recharts                             | Dashboard series rendered in React                           | Large chunk. Canvas needs additional accessibility work        | Why fill missing days?         |
| Vitest                               | Assertions and coverage                                      | Mocks hide failures. Jest needs separate integration           | Which branch is missing?       |
| Supertest                            | Exercises Express via HTTP                                   | No browser cookie model. Manual curl lacks assertions          | Which status proves denial?    |
| Testing Library                      | Find controls by role                                        | jsdom lacks layout. Snapshots miss usability                   | What can users find?           |
| Playwright Core                      | Drives installed Chromium                                    | Needs browser path. DOM simulations miss navigation            | Which browsers were checked?   |
| Docker Compose                       | Isolated services from images                                | Single host versus Kubernetes complexity                       | What survives replacement?     |
| Nginx                                | Static files and API on one origin                           | TLS setup. Separate origins complicate cookies                 | Why preserve URI?              |
| GitHub Actions                       | Schedules verification jobs                                  | Hosted execution unconfirmed. Manual gates depend on operators | Does CI deploy?                |

<a id="chapter-4"></a>

## Chapter 4. Essential JavaScript

Start with [backend/src/repositories/stock.js](../backend/src/repositories/stock.js).

```js
export function detail(id) {
  return db.stockMovement.findUnique({ where: { id }, select: historySelect });
}
export function history(query) {
  const {
    productId,
    actorId,
    type,
    from,
    to,
    q,
    sortBy,
    sortOrder,
    page,
    pageSize,
  } = query;
  const where = { productId, actorId, type, createdAt: { gte: from, lt: to } };
  if (q) {
    const match = {
      contains: q.replace(/[\\%_]/g, '\\$&'),
      mode: 'insensitive',
    };
    where.OR = [
      { reason: match },
      { product: { sku: match } },
      { product: { name: match } },
    ];
  }
  return db.$transaction(
    [
      db.stockMovement.findMany({
```

Variables bind names within scope. const prevents rebinding, let allows reassignment. Numbers and strings are primitive values. Objects and arrays can be shared by reference. Destructuring extracts named fields. Spread copies properties shallowly. Rest in parameters instead gathers remaining arguments. Map transforms lists, filter selects and reduce accumulates. Prefer fresh objects for React state so reference changes are observable.

```js
/** The caller holds the product lock. Keep millisecond timestamps strictly increasing per product. */
export async function append(tx, data) {
  const { productId, actorId, type, delta, previousQuantity, updatedQuantity } =
    data;
  const latest = await tx.stockMovement.findFirst({
    where: { productId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { createdAt: true },
  });
  const createdAt = new Date(
    Math.max(Date.now(), (latest?.createdAt.getTime() ?? 0) + 1),
  );
  await tx.product.update({
    where: { id: productId },
```

Import and export connect modules. Functions package computations. Arrow callbacks capture surrounding variables in closures. The changeStock transaction callback closes over input. Async functions return Promises. Await suspends that function until settlement, queuing a continuation as a microtask. Node can process other I/O meanwhile. Rejected await enters catch. Throwing out of a transaction aborts it. Finally runs cleanup even on failure. JSDoc describes who owns the lock.

Optional chaining stops at null or undefined. Nullish coalescing preserves zero. Date.getTime gives epoch milliseconds. Report dates use UTC boundaries. JSON.stringify serializes data for transport and loses methods. Binary numbers approximate fractions like 0.1. Keep money exact in SQL and send decimal strings to the display formatter.

<a id="chapter-5"></a>

## Chapter 5. Repository map

```text
root manifest + lockfile
  frontend/src → routes, pages, components, hooks, context, api, utils
  backend/src → config, middleware, routes, controllers, services, repositories, validators, utils
  backend/prisma → schema, migrations, seed, reconciliation
  backend/scripts + frontend/scripts → local checks
  backend/tests + frontend/tests → assertions
  deploy + compose.prod.yml + .github/workflows → packaging and verification
```

Read the [annotated tree](CODE_WALKTHROUGH.md) from main.jsx and server.js inward. Follow reverse imports to predict what a change could break.

<a id="chapter-6"></a>

## Chapter 6. Application architecture

```mermaid
flowchart TD
 Page --> Hook --> Client --> Middleware --> Router
 Router --> Controller --> Service --> Repository --> DB
 Router -->|insights| Repository
 Service -->|throw| Handler
 Handler -->|safe JSON| Client
```

One layered monolith owns the API. Configuration validates deployment inputs, utilities share operations, middleware checks identity and validators parse input. Routes select handlers. Controllers translate HTTP, services own business decisions and repositories issue queries. Insights routes also call repositories directly. Rejected handlers reach centralized error mapping. One process and database let stock and audit commit together without distributed coordination.

<a id="chapter-7"></a>

## Chapter 7. PostgreSQL fundamentals

Tables store rows of typed columns. A primary key identifies one row. Foreign keys connect rows. Many products reference one category, storing its description once (normalization). Unique keys prevent duplicate SKUs even under races. CHECK enforces row conditions. Indexes speed selected reads at write cost. JOIN follows keys and GROUP BY collapses matches.

```sql
SELECT c.name, COUNT(*) AS products, SUM(p.quantity * p."costPrice") AS value
FROM "Product" p JOIN "Category" c ON c.id=p."categoryId"
WHERE p."archivedAt" IS NULL GROUP BY c.id,c.name;
```

ACID means all writes or none (atomicity), valid constrained state (consistency), defined visibility (isolation) and committed persistence across restart (durability). MVCC retains versions for snapshots. READ COMMITTED takes a fresh snapshot per statement. REPEATABLE READ keeps one view for reports. FOR UPDATE makes conflicting writers wait. Transaction advisory locks serialize logical keys even before a movement exists. Circular waiting is a deadlock. Order locks consistently and handle aborted transactions.

<a id="chapter-8"></a>

## Chapter 8. Seven models

```mermaid
erDiagram
  Category ||--o{ Product : classifies
  Supplier ||--o{ Product : supplies
  Product ||--o{ StockMovement : records
  User ||--o{ StockMovement : performs
  User ||--o{ RefreshToken : owns
  User o|--o{ AuditLog : initiates
  User {
    uuid id PK
    string email UK
    string passwordHash
    enum role
  }
  Product {
    uuid id PK
    string sku UK
    uuid categoryId FK
    uuid supplierId FK
    decimal costPrice
    decimal sellingPrice
    int quantity
  }
  Category {
    uuid id PK
    string name UK
  }
  Supplier {
    uuid id PK
    string name
  }
  StockMovement {
    uuid id PK
    uuid productId FK
    uuid actorId FK
    int previousQuantity
    int updatedQuantity
  }
  AuditLog {
    uuid id PK
    uuid actorId FK
    string entityId
  }
  RefreshToken {
    uuid id PK
    uuid userId FK
    string digest UK
    uuid familyId
  }
```

Read [backend/prisma/schema.prisma](../backend/prisma/schema.prisma) as a dictionary. A question mark means optional, brackets mean a related collection. Other scalar fields are required. UUIDs identify rows. Default now records creation, updatedAt tracks Prisma changes and archivedAt hides a row without breaking history. Index order matters. Restrict prevents deleting referenced parents. Illustrative fragments follow.

### User

Mira, VIEWER, active. Email signs in, passwordHash verifies identity and role determines permissions. See /auth/me and /users.

```prisma
model User {
  id           String          @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  name         String
  email        String          @unique
  passwordHash String
  role         Role            @default(VIEWER)
  active       Boolean         @default(true)
  createdAt    DateTime        @default(now()) @db.Timestamptz(3)
  updatedAt    DateTime        @updatedAt @db.Timestamptz(3)
  movements    StockMovement[]
  auditLogs    AuditLog[]
  tokens       RefreshToken[]

  @@index([role, active])
}
```

### Category

Cables, described as signal cables. Unique label groups /categories.

```prisma
model Category {
  id          String    @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  name        String    @unique
  description String
  archivedAt  DateTime? @db.Timestamptz(3)
  createdAt   DateTime  @default(now()) @db.Timestamptz(3)
  updatedAt   DateTime  @updatedAt @db.Timestamptz(3)
  products    Product[]
}
```

### Supplier

Example Supply with contact and address for procurement. Search names at /suppliers.

```prisma
model Supplier {
  id            String    @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  name          String
  email         String
  contactPerson String
  phone         String
  address       String
  archivedAt    DateTime? @db.Timestamptz(3)
  createdAt     DateTime  @default(now()) @db.Timestamptz(3)
  updatedAt     DateTime  @updatedAt @db.Timestamptz(3)
  products      Product[]

  @@index([name])
}
```

### Product

CAB-01 belongs to one supplier and category. Three at 10.25 contribute 30.75. Reorder level drives warnings. See /products.

```prisma
model Product {
  id           String          @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  sku          String          @unique
  name         String
  description  String
  categoryId   String          @db.Uuid
  supplierId   String          @db.Uuid
  category     Category        @relation(fields: [categoryId], references: [id], onDelete: Restrict)
  supplier     Supplier        @relation(fields: [supplierId], references: [id], onDelete: Restrict)
  costPrice    Decimal         @db.Decimal(14, 2)
  sellingPrice Decimal         @db.Decimal(14, 2)
  quantity     Int             @default(0)
  reorderLevel Int             @default(0)
  archivedAt   DateTime?       @db.Timestamptz(3)
  createdAt    DateTime        @default(now()) @db.Timestamptz(3)
  updatedAt    DateTime        @updatedAt @db.Timestamptz(3)
  movements    StockMovement[]

  @@index([categoryId])
  @@index([supplierId])
  @@index([createdAt, id])
}
```

### StockMovement

OUT of two from three leaves one. Reason explains why. Actor and product identify who and what at /stock/movements.

```prisma
model StockMovement {
  id               String       @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  productId        String       @db.Uuid
  actorId          String       @db.Uuid
  product          Product      @relation(fields: [productId], references: [id], onDelete: Restrict)
  actor            User         @relation(fields: [actorId], references: [id], onDelete: Restrict)
  type             MovementType
  delta            Int
  previousQuantity Int
  updatedQuantity  Int
  reason           String
  createdAt        DateTime     @default(now()) @db.Timestamptz(3)

  @@index([productId, createdAt, id])
  @@index([createdAt, id])
  @@index([actorId])
}
```

### AuditLog

STOCK_OUT references a movement by type and ID. Metadata describes balance changes. Generic references are application-managed. See /audit-logs.

```prisma
model AuditLog {
  id         String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  actorId    String?  @db.Uuid
  actor      User?    @relation(fields: [actorId], references: [id], onDelete: Restrict)
  action     String
  entityType String
  entityId   String   @db.Uuid
  metadata   Json?    @db.JsonB
  createdAt  DateTime @default(now()) @db.Timestamptz(3)

  @@index([entityType, entityId, createdAt])
  @@index([createdAt, id])
}
```

### RefreshToken

Login issues a digest record. Family groups successors. Expiry and revocation bound use through /auth/refresh.

```prisma
model RefreshToken {
  id        String    @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  userId    String    @db.Uuid
  user      User      @relation(fields: [userId], references: [id], onDelete: Restrict)
  digest    String    @unique
  familyId  String    @db.Uuid
  issuedAt  DateTime  @default(now()) @db.Timestamptz(3)
  expiresAt DateTime  @db.Timestamptz(3)
  revokedAt DateTime? @db.Timestamptz(3)

  @@index([familyId])
  @@index([expiresAt])
  @@index([userId])
}
```

`seedDemo` in [demo-data.js](../backend/prisma/demo-data.js) acquires a transaction-scoped advisory lock before reading a version marker in AuditLog. If present it returns immediately; if absent it creates the complete fixture and marker in a single transaction. Colliding pre-existing rows cause rollback. The seed never truncates tables or overwrites user edits. `recordSeedMovement` reads the locked row, updates Product.quantity and inserts an attributed movement on that transaction client. Source data is in catalog.js. Six fictional suppliers cover six categories and 36 saleable items. The 78 events include opening receipts, dispatches and cycle-count adjustments. The reusable [SQL reconciliation](../backend/prisma/verify-ledger.sql) checks continuity, signed sums and last balances, including products without a ledger. The fixture uses distinct event timestamps per product.

ACID here means the whole seed commits together (atomicity), constraints govern valid rows (consistency), competing writers cannot take the same exclusive row lock at once (isolation), and committed PostgreSQL data survives a container replacement that reuses the named volume (durability). The volume is storage, not a backup. Whole-ledger continuity across rows depends on the transaction writer; arbitrary direct SQL can bypass it. Deployment backups, API-level retries and the production stock service are later work.

The test runner isolates fixtures in stockflow_test. Reconciliation checks signed totals, continuity and last balance. Matching sums alone could hide broken links.

<a id="chapter-9"></a>

## Chapter 9. Prisma ORM

An object-relational mapper translates model methods to SQL. db:generate creates the ESM client including generated TypeScript internals. Handwritten code stays JavaScript. findUnique selects one record, findMany returns a list, create inserts and update edits. Archive updates a timestamp. Nested select projects related fields.

```js
const historySelect = {
  ...select,
  product: { select: { id: true, sku: true, name: true } },
  actor: { select: { id: true, name: true } },
};
export function detail(id) {
  return db.stockMovement.findUnique({ where: { id }, select: historySelect });
}
```

Use tx throughout a transaction. Tagged templates bind parameters separately from SQL. Ordinary lookup cannot reserve an absent request ID.

```js
export async function priorRequest(tx, id) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 5))`;
  return tx.stockMovement.findUnique({ where: { id }, select });
}
```

A migration is a reviewed schema change. Use migrate dev only when authoring in isolated development. Inspect [backend/prisma/migrations/202612140001_init/migration.sql](../backend/prisma/migrations/202612140001_init/migration.sql) for checks. Apply committed SQL with migrate deploy in release. Generation changes no tables.

<a id="chapter-10"></a>

## Chapter 10. Express and HTTP

Start at [backend/src/server.js](../backend/src/server.js). Environment validation precedes listening. createApp registers Helmet, tracing, CORS, input checks, parsers and routes before fallback and errors. req carries parameters, headers and body. res sets status, headers and JSON. next delegates. A UUID links failures to structured finish events.

```js
export function createApp(limit) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use((req, res, next) => {
    const requestId = randomUUID();
    const start = process.hrtime.bigint();
    res.set({ 'X-Request-ID': requestId, 'Cache-Control': 'no-store' });
    res.on('finish', () => {
      const entry = {
        event: 'http_request',
        requestId,
        method: req.method,
        route: req.route?.path ?? 'unmatched',
        status: res.statusCode,
        durationMs: Number(process.hrtime.bigint() - start) / 1e6,
      };
      if (res.statusCode >= 500)
```

GET /api/v1/live tests the process. /api/v1/health probes storage and can return 503 while live stays green. Shutdown stops accepting requests and closes database resources.

```js
export function stockRouter() {
  const router = Router();
  router.use(authenticate);
  router.post(
    '/in',
    authorize('stock'),
    validate(changeSchema),
    controller.change('IN'),
  );
  router.post(
    '/out',
    authorize('stock'),
    validate(changeSchema),
    controller.change('OUT'),
```

<a id="chapter-11"></a>

## Chapter 11. Authentication and sessions

Read [backend/src/validators/auth.js](../backend/src/validators/auth.js). Email is trimmed, lowercased and validated up to 254 characters. Registration requires at least 12 password characters. The 72-byte UTF-8 cap also applies at login. Compare the length of a multibyte character in bytes and characters before explaining bcrypt truncation.

**What runs today.** Express serves registration, login, refresh, logout, current user, readiness and OpenAPI. The permission middleware runs in integration tests for every role. Catalog CRUD shipped in Phase 4. Stock movements shipped in Phase 5. The frontend shipped in Phase 6. Phase 7 added reports and audit browsing.

```mermaid
sequenceDiagram
  participant C as Client
  participant E as Express
  participant S as Auth service
  participant P as PostgreSQL
  C->>E: POST login with Origin and custom header
  E->>S: Validated normalized credentials
  S->>P: Look up user and compare bcrypt locally
  S->>P: Commit audit and refresh digest in a transaction
  E-->>C: Access JWT in JSON and HttpOnly refresh cookie
  C->>E: GET me with bearer JWT
  E->>P: Check active user and live family
  E-->>C: Public identity and current role
```

**Registration.** Follow backend/src/routes/auth.js → middleware/auth.js validate → validators/auth.js registerSchema → controllers/auth.js → services/auth.js register. The strict schema lowercases and trims email, checks password length and rejects extra keys. register hashes the password using bcrypt cost 12; bcrypt generates a fresh salt for each hash. A salt prevents identical passwords producing identical stored strings. Hashing permits verification without recovering the password. Encryption would require a decryption key and allow recovery of plaintext. The transaction stores only the hash, an explicit VIEWER role and a REGISTER audit event. A unique email index decides simultaneous inserts. Prisma P2002 maps to 409.

**Login.** login compares the submitted password to a stored hash, using a dummy hash even for a missing user. Incorrect credentials and inactive accounts share a generic 401. A successful transaction records LOGIN and the SHA-256 digest of a random 32-byte refresh secret. High entropy permits fast digest lookup; a human-chosen password needs the slower bcrypt path. Failed login events store action and actor if known, or an anonymous attempt identifier. The response body carries a signed access JWT; the cookie carries the raw refresh secret.

**Read a bearer.** A JWT has a header declaring its algorithm, a payload with claims and a signature covering both. Encoding is reversible, so payloads carry identifiers and expiry, never passwords. utils/security.js verifyAccess fixes HS256, issuer and audience, verifies signature and expiry and requires UUID sub and sid. middleware/auth.js authenticate then queries the live active account and at least one unrevoked, unexpired token in that family. Authentication answers “who is calling?” authorize checks “may this role perform this action?” Missing identity gives 401 and a denied permission gives 403. Read the current role on each request so demotions take effect immediately on subsequent checks.

**Rotate or log out.** In services/auth.js changeSession, repositories/auth.js lockedToken looks up the presented digest, serializes mutations by family, then rereads the token under READ COMMITTED:

```js
await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${match.familyId}, 0))`;
```

The tagged template binds a value. PostgreSQL hashes the family identifier into a lock key. The transaction holds that lock through commit. Rereading after waiting lets the second caller see the first caller's revocation. The winner consumes the old row and inserts a new digest under the original seven-day deadline. A replay commits family revocation before the service raises 401; throwing inside that transaction would undo the revocation. Logout takes the same lock, revokes the family, records LOGOUT and clears the cookie. JWT signatures themselves survive logout until expiration; StockFlow's per-request database check rejects the bearer earlier. Requests which already passed the check can finish.

**Browser boundary.** HttpOnly prevents reading the refresh cookie from JavaScript; Secure restricts it to HTTPS in production; SameSite=Lax limits cross-site delivery. CSRF uses ambient credentials to submit an unwanted action. Origin checking plus a mandatory custom header on every auth POST requires cooperation from the trusted origin. CORS allows credentialed browser reads for that configured origin. It is a browser policy, independent of authentication. XSS executing on the trusted origin can still perform authorized actions or steal an in-memory bearer. Helmet sets response headers. Express middleware runs in registration order; the central error handler emits codes without SQL, stacks or request bodies.

**Operational boundary.** The signing key and exact allowed origin come from environment configuration. Local development may generate an ephemeral key; restarting then invalidates access signatures and the browser can refresh. Production needs a persistent high-entropy secret and HTTPS origin. Rate limits use one process's memory and IP; multi-instance deployment needs a shared store and deliberate trusted-proxy configuration. Token and audit retention, password recovery, and MFA remain future work.

**Permissions in middleware/auth.js**

| Capability                                | ADMIN | MANAGER | VIEWER |
| ----------------------------------------- | ----- | ------- | ------ |
| Inventory, dashboard and report reads     | Yes   | Yes     | Yes    |
| Product, category and supplier management | Yes   | Yes     | No     |
| Stock operations                          | Yes   | Yes     | No     |
| User management and role assignment       | Yes   | No      | No     |
| Audit log access                          | Yes   | No      | No     |

**Questions beyond the design review**

- Why would throwing immediately on replay be a bug? It would roll back the update which revokes the family. Return a rejected outcome, commit, then translate it to 401.
- Why lock the family instead of only the presented row? Logout or replay can reference an ancestor while a different request rotates a descendant. A family-wide key serializes both operations.
- How do you demonstrate permission changes without implementing inventory routes? Supertest uses a test-only Express route wired to the real authenticate and authorize functions. It checks every role/permission pair and changes the role of the same logged-in fixture.
- What regression checks remain? All 24 original database cases passed, followed by 15 HTTP cases on stockflow_test. These exercise the service through Express and real PostgreSQL. Later checks covered Chromium and Nginx. Multiple instances remain unverified.

### Login, reload and authorization recovery

1. AuthPage validates email and password. authApi.login sends a credentialed POST with the required custom header, under the origin-wide cookie lock. The browser supplies Origin and processes the HttpOnly Set-Cookie header.
2. sessionClient retains the access token in a closure. GET /auth/me verifies the current user; SessionProvider supplies identity and role to the tree. Passwords and tokens never go into localStorage or sessionStorage.
3. Reload destroys the memory token. SessionProvider calls restore, which rotates the cookie under the lock and requests /me. A loading state holds the protected UI until initialization finishes. A non-secret logout marker prevents re-restoring a session the user signed out of.
4. On a protected 401 the client compares the failed request's original token to the current one. If a sibling already refreshed, use the new token. Otherwise join the pending refresh Promise or start one. Fetch refresh directly through transport so its own 401 cannot recurse. Retry the original request at most once. The backend authenticates before invoking a write handler. Ordinary 403 errors go directly to the caller.
5. Logout clears local identity, pending stock intents and query cache and advances a revision. The cookie logout uses the same Web Lock. A storage event carries only an in/out revision to other tabs. Revision/epoch checks discard stale async results. The lock is the concurrency guarantee; a broadcast or storage event alone cannot atomically elect a writer.

```mermaid
sequenceDiagram
  participant A as Tab A
  participant B as Tab B
  participant L as Origin Web Lock
  participant S as Auth API
  A->>L: Acquire cookie lock for shared refresh Promise
  B->>L: Queue refresh or restoration
  A->>S: POST refresh with current HttpOnly cookie
  S-->>A: Replacement cookie and memory JWT
  A->>L: Release after Fetch response
  L-->>B: Grant lock
  B->>S: Send current replacement cookie
  S-->>B: Next cookie and memory JWT
```

In api/client.js the core sequence is:

```js
if (flight) return flight;
```

A Promise represents an operation still running or already settled. This line lets all local waiters await the same result. The first caller starts locks.request, assigns its Promise to flight and clears that slot in finally. The lock remains held until the cookie-changing HTTP exchange has settled. This works for cooperating tabs sharing one app origin and browser cookie jar. Browsers without Web Locks disable automatic restoration/refresh and require a new interactive login. A failed or interrupted refresh can still require reauthentication. HTTPS and a single canonical frontend origin are operational requirements.

```mermaid
sequenceDiagram
Browser->>API: Register validated details
API->>DB: Store VIEWER with salted hash
API-->>Browser: 201 public identity
Browser->>API: Login
API->>DB: Compare stored hash and create session
API-->>Browser: Access token and HttpOnly cookie
Browser->>API: Bearer GET me
API->>DB: Check user and live family
API-->>Browser: Current identity
Browser->>API: Refresh under Web Lock
API->>DB: Consume old secret and insert successor
API-->>Browser: Replace cookie and access
Browser->>API: Logout
API->>DB: Revoke family
API-->>Browser: Clear cookie and 204
```

JWT header describes signing, payload carries claims and signature protects integrity. Payload is readable. A salt makes identical passwords hash differently. Memory limits persistence compared with localStorage but injected scripts could still act as the user. Coordination uses Web Locks, without BroadcastChannel.

<a id="chapter-12"></a>

## Chapter 12. Role-based access

| Capability                                                                | VIEWER | MANAGER | ADMIN |
| ------------------------------------------------------------------------- | ------ | ------- | ----- |
| Dashboard, reports including CSV, catalog and movement reads, own account | yes    | yes     | yes   |
| Catalog writes and stock operations                                       | no     | yes     | yes   |
| Users, roles, status and audit logs                                       | no     | no      | yes   |

Public signup always creates a viewer. Shell and route guards guide navigation. The server checks every protected request independently. Time of check to time of use (TOCTOU) is the gap between checking authority and acting. An admin waiting for a lock can lose authority. Recheck under that lock. Ordinary already-authorized requests can finish.

### Two administrators remove one another

```mermaid
sequenceDiagram
  participant A as Administrator A
  participant B as Administrator B
  participant DB as PostgreSQL
  A->>DB: Acquire administration transaction lock
  B->>DB: Wait for same lock
  A->>DB: Recheck A, change B, revoke B, append audit
  A->>DB: Commit and release
  B->>DB: Acquire lock and recheck B
  DB-->>B: B no longer authorized
```

READ COMMITTED gives the waiting transaction a fresh read after acquiring the lock. All role and activation writers in the API use this lock, including promotions. Simply counting two administrators and independently updating different rows could allow each transaction to remove one. A global lock sacrifices concurrent admin edits for a small, well-defined invariant. It does not serialize ordinary inventory writes. The overlap test holds the real advisory lock until PostgreSQL reports both requests waiting. A fixture-specific audit constraint independently tests rollback.

**Interview prompts with answers**

- Why does the total stay constant on page two? Both the count and valuation use the full filtered rows before LIMIT/OFFSET.
- Why bind filters and allowlist ordering? Bound values cannot inject SQL syntax. Column names and directions are SQL structure, so the service chooses known expressions.
- Why revoke a session when the user's permissions are already read from PostgreSQL? Revocation requires fresh authentication for the new account state and invalidates all prior access-token families.
- Why can an old movement still appear after archiving? Archiving excludes the product from current KPIs while preserving its ledger and actor references.

<a id="chapter-13"></a>

## Chapter 13. Catalog CRUD

**Walk through creation.** A manager POSTs /api/v1/products with an access token and metadata. Express mounts catalogRouter('product') in backend/src/app.js. In backend/src/routes/catalog.js the request passes authenticate, authorize('catalog') and validate(createSchemas.product), in order. Authentication checks the live session; authorization checks the account's current role. A viewer receives 403 before the handler gets the body. Anonymous callers receive 401. Zod trims the name, normalizes the SKU, checks UUIDs, enforces exact decimal limits and rejects unknown keys. This prevents mass assignment: adding quantity, id or archivedAt to the body gets 400.

The handler from catalogController in backend/src/controllers/catalog.js passes validated data and the trusted req.user.id to mutate in backend/src/services/catalog.js. It opens a Prisma transaction, takes shared locks on category then supplier and verifies both are active. A foreign key guarantees that the parent exists; the shared lock also prevents a concurrent archive from making the parent inactive between validation and insert. save in backend/src/repositories/catalog.js creates the product using PostgreSQL's zero-stock default. PostgreSQL's unique SKU index resolves a race between two creates; one succeeds and the other receives a domain conflict. auditMutation records the entity, actor, action and field names in the same transaction. A failed audit rolls the insert back. After commit the controller returns 201 and public selected fields, including the category and supplier labels.

**Walk through a list.** A viewer sends GET /api/v1/products?stockStatus=low&sortBy=quantity&pageSize=10. The read permission is sufficient. catalogController validates the query through listSchemas.product; services/catalog.js list delegates to repositories/catalog.js list. Destructuring extracts filters and paging arguments. Where-objects are built from validated keys. For example:

```js
if (stockStatus === 'low')
  where.quantity = { gt: 0, lte: db.product.fields.reorderLevel };
```

The first line selects the low-stock branch. The second supplies a Prisma field reference, making PostgreSQL compare each row's quantity with that same row's reorderLevel. Count and findMany receive the same where-object in a repeatable-read transaction. Sorting uses the requested column plus id for deterministic ties. Page two skips the first pageSize matches. The service returns rows and metadata, including Math.ceil(total/pageSize). Independent page requests can see different snapshots, so inserts between them can shift results.

**HTTP lifecycle.** POST creates, GET retrieves, PATCH edits supplied fields, DELETE stamps archivedAt. PUT ordinarily replaces a representation; StockFlow exposes PATCH to preserve omitted values. A stocked product produces 409 on archive. lockRow takes FOR UPDATE on the product before reading its quantity. This is compatible with inventory row locking and the SQL archive-empty check. The movement writer verifies active status after acquiring its lock. Historical movements and references remain attached to the original UUID. A missing record gives 404. Error translation exposes a code; unexpected exceptions go through app.js as a generic 500.

**Read the JavaScript.** async handlers return promises. await ensures dependent writes finish before the transaction commits. Creating an object with spread properties such as {...args, where: {id}} adds an update predicate without altering the shared selection. A caught Prisma P2002 becomes a duplicate conflict; rethrowing an unfamiliar error preserves centralized handling. select requests specific fields and nested relations instead of returning every column. UUID lock parameters use tagged SQL templates; table identifiers and lock clauses come only from fixed code. Search escapes LIKE wildcards before Prisma binds values. Sorting admits only schema-enumerated keys.

**Cost and evidence.** Foreign-key indexes support category/supplier filters. SKU uniqueness uses a database index. Case-insensitive substring searches and large offsets can require substantial scans. There are no benchmark claims. The suite exercised concurrent duplicate inserts, simultaneous parent archive/assignment, rollback on an invalid audit actor, low-stock equality and preserved movements. During verification, Prettier split a computed method call across lines and ESLint flagged it. Assigning the Supertest request to a local variable made the formatted helper unambiguous.

**Project-specific questions**

- Why can a valid foreign key still produce an invalid business assignment? Archived parents still exist. The service checks their status while holding shared locks.
- Why do page counts and records share one snapshot? Separate snapshots might describe different matching populations during concurrent changes.
- What does the archive endpoint do on a second DELETE? It returns 204 for the existing archived row without creating a second audit event.
- Why store changed field names for a supplier update? The audit identifies what changed without copying contact data. This supports accountability but does not reconstruct old values.

Movement APIs and the frontend have since shipped. Phase 7 added reports and audit browsing.

```js
export function catalogRouter(kind) {
  const router = Router(),
    controller = catalogController(kind);
  router.use(authenticate);
  router.get('/', authorize('read'), controller.list);
  router.get('/:id', authorize('read'), controller.get);
  router.post(
    '/',
    authorize('catalog'),
    validate(createSchemas[kind]),
    controller.create,
  );
  router.patch(
    '/:id',
    authorize('catalog'),
    validate(patchSchemas[kind]),
    controller.update,
  );
  router.delete('/:id', authorize('catalog'), controller.archive);
```

<a id="chapter-14"></a>

## Chapter 14. Inventory transaction engine

**Trace a stock OUT.** routes/stock.js mounts POST /api/v1/stock/out. authenticate verifies the bearer and live session; authorize('stock') permits managers and admins. validators/stock.js checks a positive int4 quantity, product UUID and trimmed reason. The router obtains actorId from req.user. A valid shape does not prove stock is available: the decision needs the current committed row.

In services/stock.js, changeStock opens a Prisma interactive transaction at READ COMMITTED. If supplied, the idempotency key is checked first. The writer then calls the same parameterized lockRow helper as catalog archiving. Inside the transaction:

```js
const product = await lockRow(tx, 'product', productId);
if (!product) throw fault(404, 'PRODUCT_NOT_FOUND');
if (product.archivedAt) throw fault(409, 'PRODUCT_ARCHIVED');
const previousQuantity = product.quantity;
```

Line one selects the product FOR UPDATE and waits for any competing writer. The next two lines reject missing or archived products while the lock is held. The last line captures the balance the calculation will actually use. OUT subtracts a positive amount; IN adds it. Negative results or int4 overflow are conflicts. For a count, expectedQuantity must match this balance. The target is absolute and delta is target minus previous. An unchanged count returns a conflict without a ledger row. A balance precondition cannot detect intervening movements that return to exactly the original quantity; a version precondition would be stronger.

repositories/stock.js append uses **tx** for every write: update Product.quantity, insert StockMovement, insert AuditLog. The movement records type, before, signed delta, after, actor, product, reason and timestamp. AuditLog.entityId is the movement ID, with numerical metadata and the same timestamp. Only after the transaction resolves does the router send 201. The returned quantity is the ending value of this movement. Corrections are new adjustments, and GET history still resolves archived products. Product and actor labels are current values; the ledger stores their stable IDs.

```mermaid
sequenceDiagram
  participant A as Issuer A
  participant P as PostgreSQL
  participant B as Issuer B
  A->>P: Begin and lock product with one unit
  B->>P: Begin and request same lock
  A->>P: Set zero and append movement and audit
  P-->>A: Commit and release lock, API returns 201
  P-->>B: Lock granted, current balance zero
  B->>P: Insufficient stock, roll back
  P-->>B: API returns 409
```

**Isolation vs atomicity.** PostgreSQL's MVCC lets ordinary readers see committed row versions without waiting on every writer. READ COMMITTED gives each statement a fresh committed view. Two HTTP handlers can overlap while JavaScript awaits I/O. If both simply read one, both could decide to issue it. An atomic group of writes alone would still allow that stale decision. Locking before the read serializes competing decisions. Atomicity separately ensures no subset of a movement's writes survives failure. Consistency also depends on foreign keys, CHECK constraints and using the transaction writer; durability comes from committing to PostgreSQL on persistent storage.

```mermaid
sequenceDiagram
  participant S as Stock service
  participant P as PostgreSQL
  S->>P: Begin and lock product
  S->>P: Write new balance
  S->>P: Insert movement
  S->>P: Insert mandatory audit
  P-->>S: Audit insert fails
  S->>P: Transaction rolls back
  Note over P: Original balance, no movement, no success audit
  S-->>S: HTTP error handler returns safe error
```

**Archive and deadlock handling.** Archive takes the identical product lock before checking for zero. A receipt that wins leaves stock and blocks archiving; an archive that wins leaves archivedAt set and blocks receipt. Keyed stock writes acquire a request lock before the single product lock. Consistent ordering avoids cycles among these writers. Deadlocks or write conflicts reported as P2034 become a 409. An ambiguous connection failure must not cause an automatic unkeyed retry: the commit might already have succeeded.

**Request identity.** requestId hashes a namespace, authenticated actor and UUID key into a UUIDv8. priorRequest serializes checks for that identity using a transaction-scoped advisory lock. The unique movement primary key is durable. On replay, sameRequest compares normalized type, product, reason and quantity, or both expected and target count. If they match, return the original immutable movement and its original balance with 200. If they differ, return 409. A different actor has a different key namespace. The original stock movement itself serves as the idempotency record, so its commit cannot become separated from the balance. A new key denotes a new operation; disabling a button alone cannot protect against network retries.

**History and reconciliation.** history constructs a Prisma where predicate for IDs, type, UTC date window [from,to) and literal search. findMany and count share a repeatable-read snapshot and deterministic sort with id as tie-breaker. The reconciliation SQL independently checks continuity, signed sums and ending balance for each product. One implementation issue was that tied millisecond timestamps and random IDs could make a correctly serialized chain appear out of order. append reads the latest event under the product lock and chooses a timestamp at least one millisecond later. Hot SKUs may accumulate lock waits and logical time can lead wall time; consider a per-product event sequence and cursor pagination if workloads justify them. Direct administrative edits can still bypass application rules.

**Evidence.** tests/stock.test.js holds a real database lock and observes all competing requests in PostgreSQL's blocking graph before releasing them. It forces movement and audit insert failures separately, checks no partial changes and reconciles after every case. No throughput or production load claims have been measured.

**Practice questions**

- Why acquire the key lock before checking the ledger? Two copies of a request could otherwise both see no committed result. The waiter rereads after the winner commits.
- Why return an old balance on replay? The caller is retrieving the outcome of its original operation. Current stock belongs to a separate product read.
- Why can a stale physical count still pass the precondition? A receipt and issue can cancel out between observation and submission. Matching quantities cannot distinguish this history.
- How do you prove genuine overlap? A parallel Promise starts multiple requests, but only the observed PostgreSQL wait chain proves that they were simultaneously waiting inside database transactions.

**Phase 6 handoff.** Refresh access tokens single-flight, coordinated across tabs; duplicate use of a refresh cookie revokes its family. Keep one stock idempotency key per intended submission and disable accidental double submits. Never retry an unkeyed write blindly. The frontend shipped in Phase 6; Phase 7 added reports and audit browsing.

```mermaid
sequenceDiagram
ManagerA->>DB: Lock SKU and read one
ManagerB->>DB: Wait on same SKU
ManagerA->>DB: Update to zero, append movement and audit
DB-->>ManagerA: Commit
DB-->>ManagerB: Lock acquired, read zero
ManagerB->>DB: Reject issue, roll back
```

```js
async (tx) => {
        const id = key ? requestId(actorId, key) : undefined;
        if (id) {
          const prior = await priorRequest(tx, id);
          if (prior) {
            if (prior.actorId !== actorId || !sameRequest(prior, type, input))
              throw fault(409, 'IDEMPOTENCY_CONFLICT');
            return { movement: prior, replayed: true };
          }
        }
        const { productId, reason } = input;
        const product = await lockRow(tx, 'product', productId);
        if (!product) throw fault(404, 'PRODUCT_NOT_FOUND');
        if (product.archivedAt) throw fault(409, 'PRODUCT_ARCHIVED');
        const previousQuantity = product.quantity;
        let updatedQuantity;
        if (type === 'ADJUSTMENT') {
          if (input.expectedQuantity !== previousQuantity)
            throw fault(409, 'STALE_COUNT');
          updatedQuantity = input.targetQuantity;
          if (updatedQuantity === previousQuantity)
            throw fault(409, 'UNCHANGED_COUNT');
        } else {
          updatedQuantity =
            previousQuantity +
            (type === 'IN' ? input.quantity : -input.quantity);
        }
        if (updatedQuantity < 0) throw fault(409, 'INSUFFICIENT_STOCK');
        if (updatedQuantity > maxQuantity) throw fault(409, 'BALANCE_OVERFLOW');
        const movement = await append(tx, {
          id,
          productId,
          actorId,
          type,
          reason,
          delta: updatedQuantity - previousQuantity,
          previousQuantity,
          updatedQuantity,
        });
        return { movement, replayed: false };
      },
      { isolationLevel: 'ReadCommitted' },
    );
```

A count checked against 5 cannot distinguish 5 → 6 → 5 from no activity. A future version number could detect both changes. An ambiguous network failure deserves the identical key and payload. A new key means a new operation.

<a id="chapter-15"></a>

## Chapter 15. React frontend

JSX describes elements. Components receive props and render from state. useState schedules rendering, useRef preserves mutable values without rendering and useEffect synchronizes external work. Context distributes session state. hooks/filters.js uses useCallback for stable function identity. useMemo would cache a computed value and is unnecessary for this explanation. Controlled fields pair value with change handlers. Conditional branches distinguish pending, empty and failed lists. Keys identify rows across reordering. Route IDs select details and search parameters describe shareable filters.

### Components and ownership

frontend/src/main.jsx builds the provider tree. JSX describes the UI using JavaScript expressions. A component receives props from its parent; for example, StockForm receives the selected product, movement type and a refetch function. Shell, PageHead, Pager, Picker and Field compose shared behavior. Shell renders Outlet where the selected page belongs. A native Fetch service is enough for this REST API. Axios would add a separate transport abstraction.

React state stores values whose changes should redraw the screen: useState in StockForm tracks the reviewed balance, conflict and receipt. useRef keeps the current operation and a synchronous pending flag across renders without triggering a redraw. This matters because two click handlers may run before React paints a disabled button. useEffect installs and cleans up storage listeners, and SearchBox cleans up its 300 ms debounce timer. useContext reads the current session. useAuth and useDetail are custom hooks that give components one interface to identity and server data. useCallback in useFilters exposes a stable URL updater while the router's setter is stable. There is no business rule that depends on useMemo; derived balances are inexpensive calculations in render.

React Router maps URLs to screens and handles back/forward navigation without fetching a new HTML page. Shell waits for session initialization and redirects anonymous visitors. WriteOnly renders Access restricted for a viewer. These are UX controls: a handcrafted HTTP request still faces backend authentication and permissions. Register has no role selector. Account settings use /auth/me data and offer theme and logout; there is no pretend profile update.

**Client state versus server state.** The user's draft reason belongs to the form. The product balance belongs to PostgreSQL. TanStack Query caches responses using keys such as [products, list, filters] and [products, detail, id]. Include page, sort and all active filters so results do not replace another query's data. A 20-second staleTime avoids immediate repeat reads. AbortSignal allows Fetch to cancel obsolete reads. invalidate() marks resource families stale and refreshes active observers after a successful write. Clear the client when identity changes. This avoids manual effect-based caches or a global Redux store attempting to own database facts.

React Hook Form registers native inputs and tracks dirty fields. zodResolver validates a submission before calling the API. Form errors are associated with inputs. The product editor uses dirty fields for PATCH so an untouched price or supplier is preserved. Controlled inputs, such as a search field with value and onChange, keep visible input and component state synchronized. Parent selectors page through filtered records, so the UI can select a parent beyond the first result page. Tailwind supplies the CSS pipeline, local shadcn/ui-style JS primitives compose Radix controls, and Lucide supplies consistent icons. Fully bespoke dialog code would also need focus management, keyboard dismissal and modal isolation.

### Presentation, verification and trade-offs

The layout uses a collapsible desktop sidebar and modal mobile navigation. Tables scroll inside their containers. Accessible status text supplements color. Radix dialogs support keyboard dismissal and focus trapping, while the wrapper returns focus to a connected trigger. Labels, inline errors, loading/status regions, actual confirmation dialogs and visible focus styles make keyboard interaction possible. CSS custom properties implement light/dark themes and only the preference is persisted. This is a Chromium smoke-tested layout; a full assistive-technology audit is a separate exercise.

Vite transforms JSX, provides local hot reload and proxies /api in development. The production build emits static HTML, CSS and lazy-loaded JavaScript. Serving assets in production requires explicit /api routing and SPA fallback. Early verification found that a redundant JSX lint plugin pulled in an older ESLint peer and could not be resolved from the root config. ESLint 10 already recognized the JSX references, so removing the plugin restored root linting. An early build warned about a monolithic chunk; route-level lazy imports separated auth and catalog code. Test evidence and commands live in TESTING.md.

Vitest runs deterministic session state tests; Testing Library uses visible labels and roles to exercise mocked component flows. The browser runner checks the production bundle with actual cookies, real API handlers and PostgreSQL, including a committed receipt whose first response was deliberately lost. Neither mock-only tests nor database-only tests cover that entire path.

**Interview questions**

- Why is a tab-local Promise insufficient? Another tab can send the same cookie at the same time. Every participating tab must acquire the shared lock before starting Fetch.
- Why keep a frozen request instead of remembering only the UUID? Later form edits paired with the old key would be a different payload and correctly receive a conflict.
- Why might the confirmed balance differ from the current stock a moment later? Other transactions can commit afterward. Preserve the operation receipt and refetch the current product.
- Why invalidate product detail and ledger queries together? One committed write changes both views, and a list query alone cannot refresh a mounted detail.
- What happens if the browser closes after a lost response? The server still has its durable operation, but this client loses its memory key. Reconcile history before another submission.

**Portfolio bullets for this checkpoint**

- Built a responsive React inventory workspace with role-aware routing, server-paged catalog management and an attributed movement ledger.
- Coordinated rotating-cookie authentication across tabs and implemented idempotent recovery for ambiguous stock writes.
- Verified inventory flows with component tests, real PostgreSQL integration suites and a Chromium test that drops a committed HTTP response.

<a id="chapter-16"></a>

## Chapter 16. Server state and Fetch

An HTTP response belongs to a specific request and account. The client adds bearer credentials and includes cookies for session exchanges. Query keys separate result sets, stale entries can refetch and mutations change server data. Never let a previous account populate the next cache.

### Catalog and stock traces

**Create a product.** Catalog opens Editor with a strict editable field set. Pick category/supplier, enter metadata and decimal prices, validate and POST using services.products.save. A 201 is followed by invalidation and a toast. There is no quantity input. Busy, error and empty states represent different outcomes.

**Filter a list.** SearchBox debounces typing, useFilters updates URLSearchParams and removes page after a filter change. useList includes these parameters in its key and passes them to GET /products. PostgreSQL performs filtering, ordering and paging. Pager uses meta.total and totalPages. After an archive, Catalog moves an empty out-of-range page to the last available page. Links and browser history preserve useful filters. Currency display uses the existing formatCurrency helper.

**Issue stock.** StockPage fetches one active product. StockForm shows the available balance and estimates the result. It captures one positive integer amount and reason and sends POST /stock/out with one UUID key. TanStack mutations disable retries. The server locks the product and verifies stock. A confirmed movement carries the balance at commit; the UI displays it, invalidates cached data and refetches. No speculative inventory update is shown.

**Stale physical count.** The expectedQuantity is the balance the operator reviewed, even if a background query later changes. The target is the absolute count. A 409 refreshes related data and suspends submission. Review latest balance reloads the product and clears the old count/reason. The operator enters a new intent; the client never silently resends a stale count.

**Lost response.** The important lines in pages/Movements.jsx are:

```js
intent.current = Object.freeze({ type, key: crypto.randomUUID(), body });
pendingStock.set(operation, intent.current);
```

The first line associates one securely generated UUID with the operation and its already frozen payload. The second retains it in tab memory under the actor, product and operation type. A pending flag blocks duplicate clicks. An ambiguous network or server failure leaves the form locked for editing. Retry original request sends that exact object again. Returning to the same form during the session can recover the object. Reload, closing the tab, or signing out loses it. If lost, inspect movement history before creating a new intent. This is a client convenience layered on the backend's durable identity.

```mermaid
sequenceDiagram
  participant U as Operator
  participant F as StockForm
  participant S as Stock API
  U->>F: Submit receipt once
  F->>S: Fixed body and key K
  S->>S: Commit balance, movement and audit
  S--xF: Response lost
  F-->>U: Outcome uncertain; offer manual retry
  U->>F: Retry original request
  F->>S: Same body and K
  S-->>F: 200 original movement and balance
  F->>F: Clear intent and refetch dependent queries
```

### Receiving stock and refreshing analytics

StockForm submits the Phase 5 request with its original idempotency key. The backend commits balance, movement and audit together. On confirmed success, [invalidate](../frontend/src/hooks/data.js) marks product, movement, dashboard, report and audit query families stale. Mounted queries refetch and later navigation fetches a fresh snapshot. Other clients observe later reads; live inventory push is outside this implementation.

```mermaid
sequenceDiagram
  participant UI as Stock form
  participant API as Stock API
  participant DB as PostgreSQL
  UI->>API: Receive units with UUID
  API->>DB: Commit balance, movement and audit
  API-->>UI: Confirmed movement
  UI->>UI: Invalidate dashboard and reports
  UI->>DB: Via API, read a new dashboard snapshot
```

<a id="chapter-17"></a>

## Chapter 17. Dashboard analytics

### Loading the dashboard

[Dashboard.jsx](../frontend/src/pages/Dashboard.jsx) calls `useInsights('dashboard/stats', params)`. The query key includes both the path and range. The central Fetch client supplies the bearer and handles session recovery. Express authenticates the caller. [dashboardSnapshot](../backend/src/repositories/analytics.js) executes related reads on one PostgreSQL REPEATABLE READ transaction. Once its first query sees a database version, later queries in that transaction see the same committed version. A product received halfway through the response cannot appear in only half the panels.

```sql
COUNT(*) FILTER (WHERE quantity > 0 AND quantity <= "reorderLevel")
COALESCE(SUM(quantity * "costPrice"), 0.00)::text
```

The first expression counts each active product whose positive balance has reached its own threshold. The second multiplies integer units by PostgreSQL NUMERIC cost, sums the exact results and supplies a decimal zero for an empty catalog. Casting to text carries the exact value through JSON. The display boundary uses the existing INR formatter. Database aggregation avoids transferring every product to React. The count of units and the count of distinct products answer different questions.

`GROUP BY` collects movements on the same UTC calendar day. Each filtered sum measures receipts, issues, positive adjustments or negative adjustments. Issues and losses are shown as positive magnitudes with distinct labels. A left join from `generate_series` supplies days without movements. A second grouping counts active products per active category, including empty categories. The historical interval includes movements of archived products. An inclusive end date becomes midnight UTC of the following day, excluded. KPIs always describe the current snapshot. Historical value at cost would require historical cost data.

Dashboard composes KPI cards, ChartCard, Recharts bars and a ring chart. ResponsiveContainer measures available space. Shared chart colors, tooltips and expandable HTML tables support reading precise values across viewport sizes. Category bars show the eight largest categories and the table includes all. A custom date range is capped at 366 days. React.lazy loads charts with the dashboard route. Vite measures emitted and gzip sizes separately; neither measures time-to-interactive.

COUNT counts products. SUM adds values. Conditional aggregation distinguishes zero from positive quantities at or below reorderLevel. GROUP BY produces categories or UTC days. Missing dates need zeroes for a continuous Recharts axis. Cost times on-hand units measures current inventory value. Revenue requires sale prices and profit requires expenses. Neither follows from these balances.

<a id="chapter-18"></a>

## Chapter 18. Reports and CSV

### Generating a valuation report

Reports.jsx stores the selected report and filters in the URL. `reportSource` in [analytics.js](../backend/src/repositories/analytics.js) builds a parameterized FROM/JOIN/WHERE fragment. User text is bound, SQL wildcard characters are escaped and sortable columns come from a fixed map. In `report`, one query counts matches and sums filtered valuation, then a second applies ORDER BY, LIMIT and OFFSET to fetch the visible rows. Both use the same snapshot and filter. The id tie-breaker orders equal costs deterministically. Separate page requests can still shift under concurrent writes.

### Exporting a filtered CSV

```js
const blob = await readInsights('reports/export', { ...params, kind });
const url = URL.createObjectURL(blob);
```

[downloadReport](../frontend/src/api/insights.js) first requests the same filtered data through the authenticated API client, which can recover an expired bearer. A successful text/csv response becomes a Blob containing bytes. The second line creates a temporary browser URL for an anchor with a download filename. The anchor is clicked and removed. A timer releases its URL after the download has started.

The server counts matches inside the same transaction used to read them. Above 5,000 matches it raises EXPORT_LIMIT before loading rows. Within the cap it skips pagination. [csv](../backend/src/routes/insights.js) writes a UTF-8 BOM, CRLF row endings and fixed column headers. Text is quoted and internal quotes doubled, preserving commas and newlines. Quoting alone does not stop spreadsheets interpreting formulas. A leading apostrophe protects formula-like untrusted text, including whitespace before a dangerous prefix and leading tabs or newlines. Signed numeric deltas and trusted NUMERIC columns keep numeric representation. Export is buffered and bounded by row count. Larger workloads would justify streaming or background exports with explicit size/time limits.

```js
export function csv(kind, rows) {
  const columns =
    kind === 'movements'
      ? movementCols
      : kind === 'valuation'
        ? { ...productCols, ...moneyCols }
        : productCols;
  const quote = (v) => '"' + String(v).replaceAll('"', '""') + '"';
  function cell(key, v) {
    if (v instanceof Date) return v.toISOString();
    if (typeof v === 'number' || Object.hasOwn(moneyCols, key))
      return String(v);
    const s = String(v ?? '');
    return quote(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(s) ? "'" + s : s);
  }
  return (
    '\uFEFF' +
    [
      Object.values(columns).map(quote).join(','),
      ...rows.map((r) =>
        Object.keys(columns)
          .map((k) => cell(k, r[k]))
```

Valuation, low stock and out of stock describe active products. Movements retain history. A Blob holds downloaded bytes. A temporary object URL gives the browser a download target. Revoke it after use so memory can be reclaimed.

<a id="chapter-19"></a>

## Chapter 19. Audit and administration

### Opening an audit event

AdminOnly restricts the React route. The API separately authenticates and checks the audit permission. [directory and adminDetail](../backend/src/repositories/administration.js) select event identifiers, actor name, action, resource and timestamp. Detail maps JSON through safeMetadata. Supported fields include changed catalog field names, movement quantities and role/status transitions. Unknown keys are discarded. Anonymous denied logins can have a null actor. The application exposes read-only audit routes. Current coverage includes registration, successful/denied login, refresh and some denied refresh attempts, logout, catalog changes, stock movements and administrative changes. Ordinary reads, exports, input validation failures and every possible rejected request are not logged. Database operators retain direct access.

### Changing a role

Administration.jsx confirms the intent, then PATCH submits one strict field. [updateAccount](../backend/src/repositories/administration.js) orders all admin edits behind one transaction-scoped advisory lock. It rereads the calling administrator, active flag and live token family after acquiring the lock, then locks the target User row FOR UPDATE. The service compares old and new values, checks self-change and active admin count, updates the user, revokes active refresh tokens and appends the mandatory event. Throwing on audit insertion rolls the entire transaction back. Public registration still assigns VIEWER. There is no generic update endpoint for other account fields.

### Deactivating an account and rejecting its next request

The same transaction marks active=false and revokes families. authenticate requires a current active user and unrevoked family on every protected request. Refresh rotation and login issuance take a shared lock on the corresponding user row, coordinating issuance with the admin's exclusive target lock. A revoked family cannot restore itself. Failed session recovery clears the browser cache and returns the operator to login. Reactivation permits a new sign-in. Idle tabs learn of an external administrative change on their next protected request. A read or ordinary stock/catalog write already authorized before revocation can finish. Historical movement and audit references retain their user IDs.

No edit/delete API exists for events. A privileged database operator could change rows. Stronger evidence would require independently protected storage.

<a id="chapter-20"></a>

## Chapter 20. Security

### Phase 8 security review

Production rehearsal verified Secure, HttpOnly, SameSite=Lax and the auth-only cookie path over local TLS. The Node process ran as uid 1000. Build contexts exclude private configuration. Nginx overwrites forwarding headers; Express retains socket-IP throttling. Before public hosting, configure trusted certificates, restricted database credentials, backups and ingress-aware rate limiting.

Scope covers the shared single-inventory application. All signed-in users can see all catalog and ledger records. The review used source inspection, dependency advisories and isolated regression tests. [OWASP Top 10:2025](https://owasp.org/Top10/2025/) informed the review.

| Endpoint group                                                                                                                       | Anonymous                                         | Viewer | Manager | Admin   |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- | ------ | ------- | ------- |
| GET live, health, OpenAPI                                                                                                            | Yes                                               | Yes    | Yes     | Yes     |
| POST register/login                                                                                                                  | Origin and custom header required for all callers | Same   | Same    | Same    |
| POST refresh/logout                                                                                                                  | Cookie session protocol and origin/header checks  | Same   | Same    | Same    |
| GET auth/me, products/categories/suppliers lists and details, stock/movements list/detail, dashboard/stats, reports including export | Denied                                            | Read   | Read    | Read    |
| Catalog POST/PATCH/DELETE and stock POST in/out/adjust                                                                               | Denied                                            | Denied | Write   | Write   |
| GET users/audit-logs list/detail and PATCH user role/status                                                                          | Denied                                            | Denied | Denied  | Allowed |

| Risk and severity                                        | Finding, change and evidence                                                                                                                                                                                                                                                                                              |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Supply chain, high advisory                              | npm reported Effect and its two dependents. Prisma config pinned Effect 3.20.0. A scoped 3.22.1 override addresses GHSA-7589-6fvf-x4pw. Prisma generation, migration checks and database tests exercise compatibility. Application exposure to the affected schema feature was not established.                           |
| Misconfiguration and cryptography, high if misconfigured | Production previously accepted any 32-character key. Require a random 32-byte hex key and reject obvious low-diversity values, HTTP origins, demo environment credentials and designated dev/test databases. Startup checks for the seed audit marker. Secret generation and storage remain operator responsibilities.    |
| Access control / insecure design                         | Strict field allowlists, server-derived actors, live roles and session families. Admin edits serialize and recheck the actor. An ordinary request authorized before revocation can finish.                                                                                                                                |
| Authentication                                           | bcrypt cost 12, maximum 72 UTF-8 bytes, dummy hash comparison, generic login rejection. HS256 requires signature, issuer, audience, expiry, iat, user and family UUIDs. Random 32-byte refresh secrets have stored SHA-256 digests. Rotation and replay rejection share a family lock.                                    |
| Injection / integrity                                    | React text rendering, validated query filters, bound Prisma SQL, server-selected sort expressions, exact NUMERIC valuation and bounded exports. CSV text cells escape quotes and neutralize spreadsheet formula prefixes. Atomic stock/audit writes and idempotency tests cover rollback and concurrent duplicate intent. |
| Logging / exceptional conditions                         | Server-generated request UUID in response and JSON completion log. Only method, route template, duration, status and safe code are emitted. Protected responses now use no-store. A generic rendering fallback and bounded non-auth fetches handle frontend failures.                                                     |
| HTTP boundary                                            | Helmet supplies CSP on API responses. Serve equivalent headers on static assets. Exact credentialed CORS, origin and custom header for cookie-auth writes, HttpOnly SameSite=Lax refresh cookie scoped to /api/v1/auth and Secure in production. JSON body limit 16 KiB; nonempty unsupported media types get 415.        |
| Residual operations risk                                 | Process-local throttling uses socket IP. Keep trust proxy disabled until ingress addresses and forwarded-header sanitization are known. A shared proxy can exhaust one quota. Backups, restore rehearsal, TLS and production admin provisioning require deployment decisions.                                             |

Git had zero tracked files and zero commits. Private .env is ignored, .env.example has blank credentials and Vite accepts public configuration only. Keep generated reports, cookies and operator secrets private. No history rewrite or database migration was performed. This review does not certify security.

CORS controls which browser origins can read responses. CSRF exploits ambient cookies. Auth POSTs require the configured Origin and X-StockFlow-Request value 1. XSS runs hostile script in a trusted origin. CSP constrains resource loading. None of these replaces server authorization.

<a id="chapter-21"></a>

## Chapter 21. Testing

Phase 10 rerun: 120 backend and 38 frontend tests passed. Backend line coverage was 91.44% and frontend line coverage was 69.20%. See [hosted verification](https://github.com/Dakshexe/stockflow-inventory-management/actions/workflows/ci.yml) for the current run. Statement, branch, function and line percentages respectively were 88.80 / 85.46 / 93.07 / 91.44 backend and 67.79 / 65.82 / 56.37 / 69.20 frontend. They count executed statements, paths, invoked functions and reached lines. Wrong assertions can still cover every line.

A unit isolates one behavior. Fixtures establish known data and mocks substitute dependencies. Integration tests exercise real layers. Component tests interact with rendered controls. Browser journeys combine the stack. Regression cases preserve fixes. For a concurrent issue assert both HTTP outcomes and persisted movement count.

A unit test isolates one boundary, e.g. frontend/tests/reliability.test.jsx replaces fetch to deliver malformed JSON. React Testing Library checks visible outcomes. Supertest exercises Express with actual PostgreSQL connections in stockflow_test. Fixtures create disposable rows and clean them; comparing session IDs across seedDemo avoids depending on other suites' sessions. Playwright drives the production build in a real browser. A regression test preserves a behavior that previously failed. Vitest V8 counts executed statements, alternative branches, called functions and covered source lines. Untested entry points remain in the denominator. Executing a line does not establish rollback or prove two requests overlapped; stock and admin tests observe actual database state and lock waits.

In backend/scripts/performance.js, the timed region includes fetch and reading the body. Median describes the middle observation; p95 is the nineteenth sorted observation of twenty. EXPLAIN estimates the plan; ANALYZE executes it and returns actual row counts and timings. A sequential scan on 36 products can cost less than visiting index and heap separately. An N+1 pattern makes an extra query for every displayed row. The five-connection pool reuses connections; page-size limits bound relation loading. See PERFORMANCE.md for measured results. MVCC gives each repeatable-read report one committed snapshot. Admin rechecks under the lock address the time between checking permissions and changing an account.

In backend/src/app.js, randomUUID creates a server-owned request ID, the response header returns it, and the finish listener writes a JSON event with status and duration. /live tests process responsiveness; /health performs SELECT 1. server.close stops accepting connections, drains requests, then disconnects Prisma. Secure production startup requires HTTPS origin, a random signing key, a separate database and no seed marker. SECURITY.md maps the OWASP risks, including parameterized SQL, escaped React text, CSP, cookie protections, CSRF, CORS, rate limiting and dependency advisories. Accessibility checks use axe plus keyboard interaction. Automated results do not measure screen-reader usability.

- Why keep real PostgreSQL in rollback tests? A mocked repository cannot verify foreign keys, transaction visibility or lock waits.
- Why keep chart code lazy? Users who only open the catalog avoid fetching the dashboard bundle.
- Why distinguish coverage from production readiness? Coverage records execution. Deployment still needs TLS, trusted ingress, backup recovery and evidence under realistic load.

<a id="chapter-22"></a>

## Chapter 22. Performance

EXPLAIN predicts a plan. ANALYZE executes it too, so use read-only queries in isolation. Sequential scans read the table. Index scans follow selected entries. Fetching relations per item would add N queries to the first page query. Reuse pooled connections and bound pages. Median is the middle timing and p95 describes the slow tail. With 20 samples it is sensitive to noise.

### Phase 8 local measurements

Local Docker Desktop reported release image sizes of 1.03 GB for the API, 1.17 GB for migration tooling and 103 MB for Nginx/static assets. These are image sizes, not measured runtime memory.

Run `npm run perf` after the database suite. Node 24.21, Windows 10.0.26200, i7-13700HX, PostgreSQL 18.7. The guarded runner uses 36 synthetic products, six categories, six suppliers, 78 movements and three users. Audit rows grew from 93 to 115. Each route had one warm-up and 20 timed loopback requests, concurrency one, including authentication checks and full response body consumption. Both runs had zero HTTP errors.

| Route            | Baseline median / p95 ms | Final median / p95 ms |
| ---------------- | -----------------------: | --------------------: |
| Product list     |            13.16 / 17.23 |         11.05 / 15.70 |
| Filtered list    |            12.30 / 15.94 |          8.22 / 10.14 |
| Detail           |              5.73 / 7.05 |           4.68 / 6.48 |
| Movement history |            10.68 / 12.18 |          9.47 / 13.91 |
| Dashboard        |            12.25 / 16.10 |         11.66 / 13.39 |
| Valuation        |             9.18 / 10.46 |          7.46 / 12.94 |
| CSV              |            10.08 / 10.98 |          9.23 / 11.62 |
| Audit list       |            10.07 / 11.19 |          9.58 / 11.60 |
| Users            |              8.14 / 9.69 |          8.50 / 10.36 |

EXPLAIN ANALYZE measured sequential scans for search (0.034 ms), category/supplier filtering (0.020), sorted low stock (0.044), dated and paged movements (0.071), valuation (0.036), ordered audit events (0.052) and admin filtering (0.010). PostgreSQL estimated 10 low-stock rows and found 12. No new index was justified at this size. Indexes carry storage and write costs. Full filtered totals, substring searches and deep offsets need representative larger data before changing plans. The shared pool has five connections; catalog relations are fetched per page with bounded queries. Durations varied in both directions. No throughput improvement is claimed.

The entry chunk changed from 410.14 to 410.98 kB (128.47 to 128.76 gzip). Dashboard charts remain lazy at 430.48 kB (122.81 gzip). Initial CSS was 22.53 kB. Browser instrumentation collects paint timings without a Lighthouse score. See [testing](TESTING.md) for coverage.

Phase 10 build measured 22.60 kB CSS (6.45 gzip), entry and dashboard sizes matched the prior final figures.

<a id="chapter-23"></a>

## Chapter 23. Docker and local deployment

A Dockerfile describes immutable image layers. A container runs an image with its own writable layer. backend/Dockerfile copies workspace manifests first, so rebuilding source can reuse the dependency layer. npm ci reads the lockfile inside Linux, including Linux bcrypt binaries. The migrate stage generates Prisma Client and retains the CLI. The runtime stage installs production dependencies and runs Node directly as uid 1000, allowing SIGTERM to reach graceful shutdown. .dockerignore allowlists the build context. frontend/Dockerfile uses Node to build Vite, then copies dist to Nginx. Build-time VITE variables are downloadable public JavaScript configuration. Runtime secrets remain on server containers.

```mermaid
flowchart LR
 Manifests --> Install --> GeneratePrisma --> MigrationImage
 GeneratePrisma --> APIImage
 Manifests --> ViteBuild --> StaticNginx
```

In deploy/nginx.conf, `proxy_pass http://api:3000;` uses the Compose service name and preserves the request URI. `try_files $uri /index.html;` resolves deep React routes; the separate API location prevents API errors from receiving HTML. TLS encrypts traffic to Nginx. Secure cookies require HTTPS and HttpOnly hides refresh tokens from scripts. The private Docker volume survives container replacement. A backup is a separate recoverable copy.

```mermaid
sequenceDiagram
 Browser->>Nginx: HTTPS POST /api/v1/auth/login
 Nginx->>Express: Origin and JSON on private network
 Express->>Postgres: Verify user and record session
 Express-->>Browser: Via Nginx, Secure HttpOnly cookie
```

```mermaid
flowchart LR
 PR --> Checkout --> Install --> PostgresTests --> Browser --> CoverageArtifact
 PR --> BuildImages --> Migrate --> HTTPSRehearsal
```

CI runs repeatable jobs on clean runners. npm caching saves downloads, while coverage artifacts preserve measured results. Continuous delivery prepares a tested release; continuous deployment would automatically ship it. StockFlow uses operator approval. The workflow has repository read permission and no deployment secrets.

```mermaid
flowchart LR
 ReviewedCommit --> VersionTag --> Approval --> Backup --> Migrate --> Start --> Probe --> Smoke
```

```mermaid
flowchart LR
 SourceDB --> CustomDump --> EncryptedCopy --> FreshDatabase --> Fingerprints --> LedgerCheck
```

Why use a one-shot migration? Each release applies schema changes once before readiness. Why two probes? A process can serve a response while its DB is unavailable. Why start with vertical scaling? More memory or CPU preserves a single pool, auth limiter and small operational footprint. Horizontal replicas require shared rate limits and pool sizing. Managed databases trade operator effort for cost. RPO limits acceptable data loss; RTO measures time to resume service. See DEPLOYMENT.md for the actual rehearsal and release constraints.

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

Development uses Vite and independently running Node. Release serves built files from Nginx. A certificate binds a public key to the local name. Use the rehearsal certificate for explicit trust. A one-shot migration must succeed before the API starts. See [provisioning](DEPLOYMENT.md).

<a id="chapter-24"></a>

## Chapter 24. CI and operations

Git stores snapshots called commits. A branch names a line of work. GitHub can host a pull request for review. Continuous integration checks changes. Delivery keeps a release ready for approval. Continuous deployment would promote automatically. Here verification is configured only. Review the workflow run attached to the release commit. Read [.github/workflows/ci.yml](../.github/workflows/ci.yml) top to bottom.

1. `name: Verify StockFlow` — Workflow label
2. `on:` — Define triggers
3. `push:` — Push event
4. `branches: [main]` — Limit pushes to main
5. `pull_request:` — Check pull requests
6. `workflow_dispatch:` — Allow manual dispatch
7. `permissions:` — Restrict token
8. `contents: read` — Read repository only
9. `concurrency:` — Group overlapping runs
10. `group: verify-${{ github.ref }}` — Use branch or PR ref
11. `cancel-in-progress: true` — Cancel obsolete run
12. `jobs:` — Define jobs
13. `verify:` — Quality job
14. `runs-on: ubuntu-latest` — Linux runner
15. `timeout-minutes: 35` — Bound elapsed minutes
16. `steps:` — Ordered actions
17. `- uses: actions/checkout@v7` — Fetch source
18. `- uses: actions/setup-node@v7` — Install Node
19. `with: { node-version: '24', cache: npm }` — Cache npm downloads for Node 24
20. `- run: npm ci` — Install locked tree
21. `- run: npm run db:env && npm run db:up` — Prepare local env and Compose DB
22. `- run: npm run coverage:backend && npm run coverage:frontend` — Run both suites serially
23. `- run: npm run lint && npm run format:check && npm run build && npm audit` — Require style, build and audit
24. `- run: CHROMIUM_PATH=$(command -v google-chrome) npm run test:browser` — Locate Chrome for browser checks
25. `- uses: actions/upload-artifact@v4` — Upload artifacts
26. `if: always()` — Attempt even on failure
27. `with:` — Configure upload
28. `name: coverage` — Name the archive
29. `path: |` — Multiline paths
30. `backend/coverage` — Server results
31. `frontend/coverage` — Browser component results
32. `retention-days: 7` — Expire after one week
33. `package:` — Independent packaging job
34. `runs-on: ubuntu-latest` — Fresh Linux runner
35. `timeout-minutes: 30` — Time limit
36. `steps:` — Begin packaging
37. `- uses: actions/checkout@v7` — Fetch same revision
38. `- uses: actions/setup-node@v7` — Install runtime
39. `with: { node-version: '24' }` — Choose Node 24
40. `- run: node deploy/init-local.js` — Generate disposable config
41. `- run: docker compose --env-file .release/local.env -f compose.prod.yml config --quiet` — Validate Compose quietly
42. `- run: docker compose --env-file .release/local.env -f compose.prod.yml up --build --wait` — Build and wait for health
43. `- run: node deploy/rehearse.js` — HTTPS rehearsal
44. `- run: node deploy/restore-check.js` — Restore comparison

Tag approved commits and record image digests. Check readiness, failure rates and request IDs. Roll back by digest only with compatible schema. Otherwise repair forward or restore into a separate verified target.

<a id="chapter-25"></a>

## Chapter 25. Backup and restoration

pg_dump -Fc produces a custom archive for pg_restore. Plain SQL would use psql. Pause competing writes for fingerprint comparisons. Phase 9 restored into a separate target and matched all seven table fingerprints with zero ledger discrepancies. This proves the rehearsal snapshot, without establishing recovery speed. RPO bounds tolerable data loss in time. RTO bounds time to recover.

Store an encrypted copy off-host with restricted access before removing staging files. Volume persistence protects restarts; it does not recover from host loss or a mistaken write. Proposed small-demo targets are 24-hour RPO (daily dumps) and four-hour RTO, pending a timed off-host drill. Retain seven daily and four weekly backups and test recovery monthly. deploy/restore-check.js creates a unique empty database, uses pg_restore --exit-on-error, compares all seven full-table fingerprints and runs verify-ledger.sql before removing its own disposable restore target.

<a id="chapter-26"></a>

## Chapter 26. Real development challenges

Treat rehearsals as controlled tests. For each row explain symptom, diagnosis, intervention and lesson aloud. See the [chronological evidence](DEVELOPMENT_LOG.md).

| Case                | Diagnosis                                                   | Response and interview lesson                                                                                                           |
| ------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Docker unavailable  | Engine connection failed before SQL                         | Check Docker Desktop and server availability before debugging Prisma                                                                    |
| Postgres port       | 5432 occupied on host                                       | Map development to 55432 and keep container port independent                                                                            |
| Windows install     | Live API locked native bcrypt during replacement            | Install in clean temporary workspace, compare binary and restore dependencies and junctions. Verify Vite and Prisma before trusting npm |
| Seed regression     | Three earlier sessions broke a zero-count assumption        | Compare before/after IDs and clean browser-owned family. Test invariants instead of emptiness                                           |
| Refresh concurrency | Parallel tabs can reuse one cookie and trigger revocation   | Share in-flight promise and serialize tabs with Web Locks                                                                               |
| Concurrent stock    | Both issuers could see one. Exercise overlap on PostgreSQL  | Lock before reading and verify movement count                                                                                           |
| Network loss        | Missing response leaves commit uncertain                    | Replay same key and frozen intent                                                                                                       |
| Physical counts     | Intervening issue invalidates expected balance              | Return conflict and require operator review                                                                                             |
| Admin race          | Waiting administrator may be demoted                        | Recheck family and role under shared lock                                                                                               |
| Spreadsheet input   | Quoted text can still run as formula                        | Neutralize risky text and preserve typed numeric deltas                                                                                 |
| Accessibility       | axe found small password target and mismatched sidebar name | Update both controls and check with keyboard as well                                                                                    |
| Audit advisories    | Three high findings traced to dependency tree               | Scoped Effect override and repeat audit                                                                                                 |
| Fingerprint         | Login changed sessions and event data                       | Read-only exclusion reconstructed old digest. Preserve legitimate rows                                                                  |
| TLS bootstrap       | Windows OpenSSL lacked configuration                        | Supply deploy/openssl.cnf for reproducibility                                                                                           |
| Migration rehearsal | Fresh volume needed schema                                  | Apply migrations then verify no pending changes                                                                                         |
| Outage rehearsal    | Database inaccessible while process still responded         | Assert live succeeds and readiness returns 503. Monitor both                                                                            |
| Recovery rehearsal  | A persistent volume alone cannot prove recoverability       | Restore separately and compare seven hashes plus ledger                                                                                 |

<a id="chapter-27"></a>

## Chapter 27. Design trade-offs

JavaScript keeps one language while TypeScript could catch more shape errors. PostgreSQL gives foreign keys and locks where MongoDB would change relationship handling. Prisma centralizes model access while direct SQL gives precise locking. A monolith avoids distributed commits. Signed JWTs still require a session lookup for revocation. Archiving keeps history but requires active filters. Row locks trade waiting for simpler decisions. Optimistic versions could increase retries. Offsets allow page numbers but cursors handle deep scrolling better. Current valuation avoids historical cost layers but cannot answer past valuation questions. Process limits avoid a shared store until replicas appear. Compose on one local host avoids cluster and cloud operations while losing public reach and redundancy.

<a id="chapter-28"></a>

## Chapter 28. Future improvements only

Measure larger inventories before indexing or cursor migration. Introduce per-location balances and transactional transfers, then currency codes and explicit conversion dates. Share throttling across replicas and instrument request traces and pool waits. Move large exports to expiring background jobs. Persist uncertain intents with account isolation and add movement versions for recounts. Expand component branches and cross-browser tests. Trim runtime images, automate encrypted off-host restores and review trusted ingress before considering cloud hosting.

<a id="chapter-29"></a>

## Chapter 29. Project presentation

**Thirty seconds / HR.** StockFlow is a JavaScript inventory application for a single stockroom. A manager can receive, issue and recount items while viewers inspect current balances and history. The interesting case is two people issuing the last unit. PostgreSQL orders those writes, and each successful change leaves a movement and an audit event. I can demonstrate the result locally over HTTPS.

**Two minutes.** Start with that pitch. Walk through a receipt, then draw the last-unit timeline in chapter 14. Explain how a retry differs from a second issue. Finish with the test evidence and one limitation.

**Five minutes.** Spend one minute each on the three tiers, session rotation, normalized product relationships, the locked transaction and a real rollback assertion. Draw the arrows while speaking. Explain why shared storage simplifies atomicity and why the local test cannot establish throughput.

**My role.** “I used Codex for assisted development. I specified the single-location and valuation constraints.” Add only changes and tests you personally reviewed. Use the [ten-minute demo](DEMO_SCRIPT.md).

<a id="chapter-30"></a>

## Chapter 30. Final revision

Redraw chapters 6, 8, 11 and 14. Explain the valuation join and [backend/prisma/verify-ledger.sql](../backend/prisma/verify-ledger.sql). Trace POST /auth/login, POST /stock/out and GET /dashboard/stats. Prove authorization at middleware and rollback in stock.test.js. Ask why one transaction alone is insufficient.

**Glossary.** SKU identifies an item for people. UUID identifies a record. Delta is a signed change. Ledger means ordered movement history. Snapshot means one consistent view. Idempotency means replay without duplicating an effect. A family groups rotated sessions. A fixture provides known test data. Ingress is the public-facing request entry point.

[Study index](START_HERE.md) · [Master guide](MASTER_STUDY_GUIDE.md) · [Questions](INTERVIEW_QA.md) · [Source tour](CODE_WALKTHROUGH.md) · [Request traces](REQUEST_FLOWS.md) · [Practice](PRACTICE_EXERCISES.md) · [Schedule](STUDY_PLAN.md) · [Demo](DEMO_SCRIPT.md) · [Résumé](RESUME.md) · [Quick reference](PROJECT_REFERENCE.md) · [Ten recall prompts](CHEAT_SHEET.md)
