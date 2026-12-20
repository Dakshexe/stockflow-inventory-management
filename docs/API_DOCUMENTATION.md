# StockFlow HTTP API

GET /api/v1/live is public and returns `{"data":{"live":true}}`. GET /api/v1/health returns 503 when the database probe fails. Responses include X-Request-ID and Cache-Control: no-store. A nonempty unsupported POST/PATCH/PUT body receives 415 JSON_REQUIRED.

## Phase 7 analytics, reports and administration

All paths below use /api/v1 and a Bearer access token. [OpenAPI](../backend/openapi.json) specifies query parameters, request bodies, response schemas and errors. Unknown fields are rejected.

| Method and path                                      | Access and response                                                                                                           |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| GET /dashboard/stats                                 | Any signed-in user. data contains current, distribution, trend, recent, from and to                                           |
| GET /reports/valuation                               | Active products, exact unitCost and value strings plus summary.valuation across all matches                                   |
| GET /reports/low-stock and GET /reports/out-of-stock | Active products with positive quantity at/below reorder level, or zero units, respectively                                    |
| GET /reports/movements                               | Ledger, including archived products. Signed delta, previous/resulting quantities, reason, actor and timestamp                 |
| GET /reports/export                                  | Same permissions and filters. Required kind is valuation, low-stock, out-of-stock or movements. Complete CSV up to 5,000 rows |
| GET /audit-logs and GET /audit-logs/{id}             | Admin. List by creation time then id. Detail includes allowlisted metadata                                                    |
| GET /users and GET /users/{id}                       | Admin. Public identity, role, active, createdAt and updatedAt                                                                 |
| PATCH /users/{id}/role                               | Admin. Strict JSON with only role (ADMIN, MANAGER or VIEWER)                                                                  |
| PATCH /users/{id}/status                             | Admin. Strict JSON with only active (boolean)                                                                                 |

Lists accept page (default 1), pageSize (default 25, maximum 100), q and sortOrder. Report and directory lists return data and meta; reports also return summary.total. Inventory reports accept categoryId, supplierId and sortBy=name/sku/quantity/value. Movements accept productId, type, from, to and sortBy=createdAt/delta. Audit supports actorId, action, entityType, entityId, from and to; q searches actor name, resource type and action. Users accept role and active=true/false; q searches name/email. All sort orders break ties by id. Dashboard accepts range=7/30/90 or both from and to, up to 366 days. All Phase 7 date inputs are UTC calendar dates, inclusive at both ends; the database uses an exclusive next-midnight upper bound. Date filtering affects dashboard trend and recent movements only.

Current products/units/valuation and health classification exclude archived products. Active categories and suppliers are counted separately. Each category count measures active products. The four trend columns contain positive magnitudes. Reports and each dashboard response use repeatable-read snapshots. Separate HTTP requests may see different committed data. CSV accepts report pagination parameters but exports the full filtered result. Files use fixed filenames, UTF-8 BOM, CRLF and escaped text. Oversized exports return 400 EXPORT_LIMIT.

Admin edits revalidate the actor and family under a shared administrative transaction lock, refuse actual self-edits or final-admin removal (409 SELF_CHANGE/LAST_ADMIN), revoke all target sessions and append a mandatory audit record. Identical field values return the current record. Protected requests made after commit observe the change; already-authorized ordinary requests can finish. Invalid input gives 400, invalid identity 401, missing permission 403 and missing details 404.

### PowerShell walkthrough

Run with the API at localhost:3000. Login below creates a session and an audit record. Reading the password interactively keeps it out of command history.

```powershell
$apiBase = 'http://localhost:3000/api/v1'
$credential = Get-Credential -UserName 'admin@stockflow.example' -Message 'Enter the local demo password'
$loginBody = @{ email=$credential.UserName; password=$credential.GetNetworkCredential().Password } | ConvertTo-Json
$sessionResult = Invoke-RestMethod "$apiBase/auth/login" -Method Post -ContentType 'application/json' -Headers @{ Origin='http://localhost:5173'; 'X-StockFlow-Request'='1' } -Body $loginBody
$headers = @{ Authorization="Bearer $($sessionResult.data.accessToken)" }
(Invoke-RestMethod "$apiBase/dashboard/stats?range=7" -Headers $headers).data
(Invoke-RestMethod "$apiBase/reports/valuation?q=carton&pageSize=1" -Headers $headers).summary
Invoke-WebRequest "$apiBase/reports/export?kind=valuation&q=carton" -Headers $headers -OutFile "$env:TEMP/stockflow-valuation.csv"
(Invoke-RestMethod "$apiBase/audit-logs?pageSize=10" -Headers $headers).data
(Invoke-RestMethod "$apiBase/users?role=VIEWER" -Headers $headers).data
```

**Writes to the selected database.** Use a disposable account in an isolated database for this demonstration. Copy its UUID into the prompt. Both changes revoke its existing sessions.

```powershell
$targetId = Read-Host 'Disposable user UUID'
Invoke-RestMethod "$apiBase/users/$targetId/role" -Method Patch -Headers $headers -ContentType 'application/json' -Body '{"role":"MANAGER"}'
Invoke-RestMethod "$apiBase/users/$targetId/status" -Method Patch -Headers $headers -ContentType 'application/json' -Body '{"active":false}'
```

## Browser integration

The Vite dev proxy forwards /api to localhost:3000. The default public prefix in api/client.js is /api/v1. Fetch includes credentials, the memory bearer when available, and X-StockFlow-Request: 1 on writes. The browser sets Origin itself. The client handles empty 204 responses, parses the existing error.code envelope, and passes AbortSignal for cancellable reads. A protected 401 can trigger one serialized refresh and one replay of the request. A 403 remains a permission error.

| UI action                       | Existing API operation                                                                                   |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Login / restore / sign out      | POST /auth/login or /auth/refresh, GET /auth/me, POST /auth/logout                                       |
| Public registration             | POST /auth/register without role                                                                         |
| Catalog list / detail           | GET /products, /categories, /suppliers with validated filters; GET resource by id                        |
| Create / edit / confirm archive | POST collection, PATCH changed fields only, DELETE by id                                                 |
| Receive / issue                 | POST /stock/in or /stock/out with productId, quantity, reason and Idempotency-Key                        |
| Count                           | POST /stock/adjust with productId, targetQuantity, captured expectedQuantity, reason and Idempotency-Key |
| Ledger                          | GET /stock/movements and /stock/movements/{id}; UTC date window [from,to)                                |

Actor filtering accepts a UUID from a movement detail. No API exists to enumerate users for a staff picker. There are no frontend calls to future dashboard, audit or admin endpoints.

## Phase 5 inventory API

The final contract uses these paths under /api/v1; the early /movements proposal is superseded. Authenticate with a bearer token. No write endpoint accepts actorId, previousQuantity, delta, resulting balance or arbitrary reference fields. The existing schema has no separate reference field. Put a non-sensitive business reference in reason if useful.

| Method and path           | Inputs                                                                            | Result                                                     |
| ------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| POST /stock/in            | productId, positive integer quantity, reason                                      | 201 receipt                                                |
| POST /stock/out           | Same body                                                                         | 201 issue; insufficient stock returns 409                  |
| POST /stock/adjust        | productId, expectedQuantity, targetQuantity, reason                               | 201 count adjustment; stale or unchanged count returns 409 |
| GET /stock/movements      | Optional productId, actorId, type, from, to, q, sortBy, sortOrder, page, pageSize | 200 list and meta                                          |
| GET /stock/movements/{id} | Movement UUID                                                                     | 200 detail, including current product and actor labels     |

ADMIN and MANAGER can write. All authenticated roles can read. Quantities fit PostgreSQL int4 (maximum 2147483647); counts may be zero. reason is trimmed and must contain 3–500 characters. Creation returns data.movement and data.quantity, the balance **at that commit**. The actor is derived from the session. Invalid input returns 400; missing authentication 401; denied permission 403; missing entity 404; archived, insufficient, stale, no-op or overflow state 409. Unexpected failures return 500 with a safe code.

Use a new UUID Idempotency-Key header per intended action. Identical normalized payload and operation from the same actor replay as 200 with the original body, even after later stock changes or archival. Changed payload/operation returns 409. Failed transactions do not reserve a key. Without a key, repeated valid calls are separate movements. Keep the key across an ambiguous timeout; do not generate a new key to retry. Privileges are checked again on replay.

History uses ISO instants with Z or explicit UTC offsets, normalized to UTC milliseconds, from inclusive and to exclusive. Specify from < to. q is a literal case-insensitive substring of reason, product SKU or name. type accepts IN, OUT or ADJUSTMENT. sortBy accepts createdAt (default), delta or updatedQuantity; sortOrder defaults to desc. The id tie-breaker follows the same direction. Page defaults to 1, size to 25 (maximum 100). Totals and rows share a repeatable-read snapshot. Archived products remain visible. No movement edit or delete operation exists.

### PowerShell verification

**Read-only with an existing bearer.** Set $base to the API base ending in /api/v1 and $headers to the Authorization header from the login walkthrough.

```powershell
$page = Invoke-RestMethod "$base/stock/movements?pageSize=3&sortOrder=desc" -Headers $headers
$page.data
Invoke-RestMethod "$base/stock/movements/$($page.data[0].id)" -Headers $headers
```

**Writes: disposable database only.** For a repeatable automated demonstration, use `npm.cmd run db:test`. For manual mutations, start an API pointed at a separate disposable copy of the seeded database, log in there as manager, and choose a disposable active product with zero starting balance. Keep the standard test fixture intact. The example below assumes $base, $headers and $productId refer to that disposable session.

```powershell
function Send-Stock($path, $body, $key) {
  $writeHeaders = $headers.Clone()
  $writeHeaders['Idempotency-Key'] = $key
  Invoke-RestMethod "$base/stock/$path" -Method Post -Headers $writeHeaders -ContentType application/json -Body ($body | ConvertTo-Json)
}
$key = [guid]::NewGuid().ToString()
$receipt = @{productId=$productId; quantity=4; reason='Disposable receipt'}
Send-Stock 'in' $receipt $key
Send-Stock 'in' $receipt $key  # replay, still four units
Send-Stock 'out' @{productId=$productId; quantity=1; reason='Disposable issue'} ([guid]::NewGuid().ToString())
Send-Stock 'adjust' @{productId=$productId; expectedQuantity=3; targetQuantity=2; reason='Physical recount'} ([guid]::NewGuid().ToString())
Invoke-RestMethod "$base/stock/movements?productId=$productId&sortOrder=asc" -Headers $headers
```

## Phase 4 catalog API

Each collection supports GET and POST; each /{id} supports GET, PATCH and DELETE. Collections are /api/v1/products, /api/v1/categories and /api/v1/suppliers. All require a bearer token. All roles may read. Only ADMIN and MANAGER may write. See [OpenAPI](../backend/openapi.json) for field limits, examples, response schemas and parameters.

GET lists default to active records, page 1, pageSize 25, name ascending. Set status=active|archived|all, pageSize=1..100, page=1..1000000, sortOrder=asc|desc. All accept sortBy=name|createdAt|updatedAt; products additionally support sku, quantity, reorderLevel, costPrice and sellingPrice. Ties use id ascending. q is a literal case-insensitive substring: product name/SKU, category name, or supplier name/email/contact person. Products also accept categoryId, supplierId and stockStatus=low|out|in-stock. Low means 0 < quantity ≤ reorderLevel, out means zero and in-stock means above the individual threshold. Results carry data and meta.page/pageSize/total/totalPages. Empty matches have totalPages=0.

POST requires all documented editable fields. PATCH accepts a nonempty subset. Send price strings for exact decimal input; values must fit decimal(14,2). SKU is trimmed and uppercased. Stock always starts at zero and quantity is excluded from writes. Product responses include parent IDs and names. Parent responses include _count.products across active and archived products. DELETE archives, preserves history and returns 204; repeating it returns 204. Archived records remain readable by ID and reject edits. Active products block parent archival. Duplicate keys, stocked archive or archived reference return 409. Invalid references on assignment and invalid payloads/queries return 400. A valid but absent resource ID returns 404.

### Manual catalog verification in PowerShell

Use a local demo MANAGER or ADMIN. The following creates three uniquely named demo rows and archives them at the end. For read-only inspection run the login and GET commands alone.

```powershell
$base = 'http://localhost:3000/api/v1'
$cred = Get-Credential -UserName 'manager@stockflow.example' -Message 'Enter the local demo password'
$login = Invoke-RestMethod "$base/auth/login" -Method Post -ContentType application/json -Headers @{ Origin='http://localhost:5173'; 'X-StockFlow-Request'='1' } -Body (@{email=$cred.UserName;password=$cred.GetNetworkCredential().Password} | ConvertTo-Json)
$headers = @{ Authorization="Bearer $($login.data.accessToken)" }
function Invoke-Catalog($method,$path,$payload) {
  $argsForRequest = @{Uri="$base/$path"; Method=$method; Headers=$headers}
  if ($null -ne $payload) { $argsForRequest.ContentType='application/json'; $argsForRequest.Body=$payload | ConvertTo-Json }
  Invoke-RestMethod @argsForRequest
}
$tag = [guid]::NewGuid().ToString('N')
$c = (Invoke-Catalog Post categories @{name="Demo $tag";description='Consumables'}).data
$s = (Invoke-Catalog Post suppliers @{name="Supply $tag";email='desk@example.test';phone='+91 1234567890';contactPerson='Asha';address='Unit 2'}).data
$p = (Invoke-Catalog Post products @{name='Tape';sku="DT-$tag";description='48 mm roll';categoryId=$c.id;supplierId=$s.id;costPrice='12.50';sellingPrice='15.00';reorderLevel=5}).data
Invoke-Catalog Get "products?categoryId=$($c.id)&stockStatus=out&pageSize=10"
foreach ($path in @("products/$($p.id)","categories/$($c.id)","suppliers/$($s.id)")) {
  Invoke-Catalog Get $path
  Invoke-Catalog Patch $path @{name="Revised $tag"}
}
Invoke-Catalog Delete "products/$($p.id)"
Invoke-Catalog Delete "categories/$($c.id)"
Invoke-Catalog Delete "suppliers/$($s.id)"
Invoke-Catalog Get "products/$($p.id)"
```

## Phase 3 · running endpoints

The machine-readable OpenAPI 3.1 contract is served at GET /api/v1/openapi.json and lives in [openapi.json](../backend/openapi.json). Paths below are relative to /api/v1. Every POST requires the configured Origin and X-StockFlow-Request: 1. JSON bodies are limited to 16 KiB. The /auth prefix shares a limit of 60 requests per IP per minute per process.

| Method and path     | Input                              | Successful response                                                            |
| ------------------- | ---------------------------------- | ------------------------------------------------------------------------------ |
| POST /auth/register | name, email, password              | 201 data with id, name, normalized email and VIEWER role                       |
| POST /auth/login    | email, password                    | 200 data.accessToken and Set-Cookie for stockflow_refresh                      |
| POST /auth/refresh  | Refresh cookie                     | 200 replacement access token and replacement cookie, original session deadline |
| POST /auth/logout   | Refresh cookie if present          | 204, clear cookie and revoke matching family                                   |
| GET /auth/me        | Authorization: Bearer access token | 200 public current user                                                        |
| GET /health         | None                               | 200 data.ready=true, or 503 when database unavailable                          |

Errors are JSON with error.code. Invalid input returns 400; invalid credentials, expired access or replay return 401. Origin/header denial or missing permission returns 403. Duplicate normalized email returns 409. Large bodies return 413 and throttled requests return 429. The strict registration schema rejects role and unexpected fields. Passwords require at least 12 characters and at most 72 UTF-8 bytes when registering. The refresh cookie is HttpOnly, SameSite=Lax, path /api/v1/auth and Secure in production. Access tokens are delivered only to the calling client in JSON. Keep them in memory in the future frontend.

### PowerShell walkthrough

Start the API with `npm.cmd run db:up`, `npm.cmd run db:generate` and `npm.cmd start` in the repository root. In a second terminal run the following. Registration creates one new local viewer. The random password and bearer are kept in variables.

```powershell
$api = 'http://localhost:3000/api/v1/auth'
$headers = @{ Origin = 'http://localhost:5173'; 'X-StockFlow-Request' = '1' }
$email = "reader-$([guid]::NewGuid())@example.test"
$password = [guid]::NewGuid().ToString()
$account = @{ name = 'Local Reader'; email = $email; password = $password }
Invoke-RestMethod "$api/register" -Method Post -Headers $headers -ContentType application/json -Body ($account | ConvertTo-Json)
$login = Invoke-RestMethod "$api/login" -Method Post -Headers $headers -ContentType application/json -Body (@{email=$email;password=$password} | ConvertTo-Json) -SessionVariable session
Invoke-RestMethod "$api/me" -Headers @{Authorization="Bearer $($login.data.accessToken)"}
$renewed = Invoke-RestMethod "$api/refresh" -Method Post -Headers $headers -WebSession $session
Invoke-RestMethod "$api/me" -Headers @{Authorization="Bearer $($renewed.data.accessToken)"}
Invoke-RestMethod "$api/logout" -Method Post -Headers $headers -WebSession $session
```

The last bearer should now receive 401 on /me. Refresh requests from multiple tabs must coordinate a single rotation; two uses of the same cookie invalidate the family.

## Historical design notes

The following records earlier proposals. For implemented behavior see [current reference](PROJECT_REFERENCE.md) and [request flows](REQUEST_FLOWS.md).

### Historical design and future resources

Base path `/api/v1`. This is a design reference. The implemented auth routes above supersede the early session proposals in this design table. Roles below are minimums: read includes every authenticated role, manage includes MANAGER and ADMIN, admin is ADMIN only.

| Method             | Relative path                        | Access                          | Intent and success                                                                                             |
| ------------------ | ------------------------------------ | ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| GET                | /health                              | Public                          | 200 when ready, 503 if required storage is unavailable; minimal status                                         |
| POST               | /auth/register                       | Public                          | 201; name, email and password. Strict schema rejects role input. Creates a VIEWER.                             |
| POST               | /auth/login                          | Public                          | 200; return access token and set refresh cookie.                                                               |
| POST               | /auth/refresh                        | Refresh cookie                  | 200; rotate refresh cookie and return access token                                                             |
| POST               | /auth/logout                         | Session cookie                  | 204; revoke the refresh family and clear cookies with matching paths                                           |
| GET                | /auth/me                             | Read                            | 200; current id, name, email and role                                                                          |
| GET                | /users                               | Admin                           | 200; paged public account records                                                                              |
| PATCH              | /users/:id                           | Admin                           | 200; change role or active status; preserve at least one active admin                                          |
| GET                | /products                            | Read                            | 200; search, filters, stable sort and pagination                                                               |
| POST               | /products                            | Manage                          | 201; create a uniquely identified product at zero; receive opening units through /stock/in                     |
| GET, PATCH, DELETE | /products/:id                        | Read for GET; manage for writes | 200 detail, 200 metadata update, 204 archive at zero stock                                                     |
| GET, POST          | /categories                          | Read / manage                   | 200 collection, 201 create name and description                                                                |
| GET, PATCH, DELETE | /categories/:id                      | Read / manage / manage          | 200 detail or update, 204 archive an unused category                                                           |
| GET, POST          | /suppliers                           | Read / manage                   | 200 collection, 201 create supplier and contact details                                                        |
| GET, PATCH, DELETE | /suppliers/:id                       | Read / manage / manage          | 200 detail or update, 204 archive an unused supplier                                                           |
| POST               | /stock/in, /stock/out, /stock/adjust | Manage                          | 201; IN/OUT use positive quantity, ADJUSTMENT uses nonnegative targetQuantity. Require productId and reason.   |
| GET                | /stock/movements                     | Read                            | 200; paged history with productId, type, actorId and date filters                                              |
| GET                | /dashboard                           | Read                            | 200; active product count, units, cost valuation, low/out counts, trends, category counts and recent movements |
| GET                | /reports/valuation                   | Read                            | 200; active product, quantity, cost and extended value                                                         |
| GET                | /reports/low-stock                   | Read                            | 200; positive low balances and reorder levels; separate out-of-stock filter in catalog                         |
| GET                | /reports/movements                   | Read                            | 200; ledger rows with actor, reason, type, before, delta, after and timestamp                                  |
| GET                | /audit-logs                          | Admin                           | 200; paged allowlisted event records                                                                           |
| GET                | /docs                                | Configured environment          | Swagger UI for the implemented API                                                                             |

## Representation

Single-resource and list responses use `{ "data": … }`. Lists also include `meta` with `page`, `pageSize`, `total` and `totalPages`. A 204 has an empty body. Errors use `{ "error": { "code": "INSUFFICIENT_STOCK" } }`. Return 400 for malformed or invalid inputs, 401 for absent/invalid identity, 403 for denied role/origin, 404 for missing resources, 409 for duplicates, dependent references or impossible stock changes, 429 for throttling and 500 for unexpected errors. Keep stacks, SQL and secrets server-side and redact sensitive logging fields.

Example `POST /api/v1/stock/out` body:

```json
{
  "productId": "41eef2aa-e17c-4977-b76b-fd947e7048da",
  "quantity": 3,
  "reason": "Issued to assembly"
}
```

Server derives the actor from the session and computes both balances. Product PATCH rejects quantity, actor, timestamps and unknown fields. Catalog reads accept `q` (name/SKU), `categoryId`, `supplierId`, `stockStatus=in-stock|low|out`, archive status, `sortBy`, `sortOrder`, `page` (default 1) and `pageSize` (default 25, maximum 100). Allowlist sortable fields and append id to break ties. An empty result is 200 with an empty array.

## Dates and exports

Use ISO UTC timestamps and half-open windows [from,to), rejecting inverted bounds. Movement reports filter by movement timestamp. Valuation and low-stock reports are current snapshots; an optional window restricts the product set to those with a movement during that window. Label that filter “Product activity period” in the UI and identify the snapshot time. The result cannot reconstruct historical prices. Use `format=csv` on each report to export all matching rows with the same authorization and filter rules. Quote/escape delimiters, quotes and line breaks; neutralize formula-leading text including whitespace/control-prefixed formulas before serialization. Retain numeric columns as validated numbers.

## Session controls

The implemented session protocol is specified above. The report and admin-resource paths in the design table remain future endpoints.
