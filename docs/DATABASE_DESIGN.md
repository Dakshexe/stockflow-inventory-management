# Database design

The isolated warehouse volume uses the original migration through prisma migrate deploy. Replaying deployment found zero pending migrations. A custom-format PostgreSQL dump restored all seven tables into a fresh target and passed ledger reconciliation.

Phase 8 retained the existing schema and indexes after local EXPLAIN ANALYZE. An expected quantity detects balance changes, but intervening opposite movements can restore the same quantity. Require a movement revision only if strict count-history matching becomes a requirement.

## Phase 7 database use

Phase 7 uses the seven existing tables and original migration. PostgreSQL computes inventory valuation with NUMERIC multiplication and SUM. REPEATABLE READ groups related counts, pages and trend reads. The UTC time series uses the StockMovement timestamp index for the interval and generate_series for empty dates. Administration uses a transaction-scoped advisory lock (7401, 7) for the cross-row active-admin invariant and a row lock on the target user. Existing role/active and token userId indexes support membership checks and revocation. User history survives deactivation. Substring filtering, full valuation and high offsets can still scan many rows. No production-scale benchmark was performed.

## Implemented inventory ledger

The existing seven models and migration support Phase 5 unchanged. The product row is the serialization point for archive and stock writes. The seed writer also uses SELECT FOR UPDATE. Each HTTP stock change carries an actor, signed delta, previous and ending balance and reason. Its audit event references the movement UUID as entityId and stores productId, type, delta and balances; createdAt is shared with the movement.

While holding the product lock, append reads the latest ledger time through the (productId,createdAt,id) index and assigns max(current time, previous timestamp + 1 millisecond). This avoids ordering by a random UUID for simultaneous changes to one SKU, even if wall time moves backwards. Millisecond logical timestamps can run ahead of wall time during a burst. Across products equal timestamps are ordered by id. verify-ledger.sql orders each chain by createdAt,id, checks adjacent balances and compares the sum and final value with Product.quantity.

A keyed mutation uses a deterministic UUIDv8 derived from the actor UUID and client key in the existing unique StockMovement.id. A transaction-scoped advisory lock serializes use of that identity before looking it up. The immutable row stores everything needed to compare normalized requests and reconstruct the original write response. Unkeyed rows retain database-generated UUIDs. Removal or manual mutation of history would undermine replay and reconciliation guarantees.

## Catalog enforcement in Phase 4

The existing SKU and case-folded category indexes remain authoritative during concurrent creates. The catalog API writes metadata and archivedAt; opening stock uses the database default zero. Product archive locks the product before checking quantity. Assignment takes shared parent locks in category/supplier order, while parent archive takes an exclusive row lock and checks active references. Historical product links and movements survive archiving. Product, Category and Supplier changes commit together with AuditLog entries for CREATE, UPDATE or ARCHIVE. Metadata lists changed fields without supplier contact values. No new migration or index was required.

## Phase 3 use of the existing tables

Registration writes User and AuditLog atomically. Login and rotation write a unique SHA-256 digest to RefreshToken. Each family has one absolute expiration; consumed rows carry revokedAt and remain for replay detection. Refresh, logout and detection of a consumed token take a PostgreSQL advisory transaction lock keyed by family. Audit actions are REGISTER, LOGIN, LOGIN_DENIED, REFRESH, REFRESH_DENIED and LOGOUT. They track creation, sessions, credential failures and suspicious reuse. Rows contain actor and entity identifiers and action only. An unknown-email denial uses a random attempt identifier and null actor. No schema change or development data migration was needed.

Phase 2 implements all seven models in [schema.prisma](../backend/prisma/schema.prisma). PostgreSQL executes the versioned [initial migration](../backend/prisma/migrations/202612140001_init/migration.sql). Times are timestamptz instants and quantities are whole saleable units. INR is the default display currency.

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

| Model         | Columns beyond the diagram and constraints                                                                                                                                                                                                  | Query paths                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| User          | Name, normalized unique email, bcrypt hash, ADMIN/MANAGER/VIEWER (default VIEWER), active flag, createdAt and updatedAt. Deactivate users to preserve authorship.                                                                           | Email login, active users by role                                           |
| Category      | Unique canonical name, description, archivedAt, createdAt and updatedAt.                                                                                                                                                                    | Active names for selectors                                                  |
| Supplier      | Name, contactPerson, email, phone, address, archivedAt, createdAt and updatedAt. Names need not be unique.                                                                                                                                  | Active suppliers by name                                                    |
| Product       | Name, description, canonical uppercase SKU, required category and supplier, decimal(14,2) prices, quantity default zero, reorderLevel, archivedAt and timestamps. Status is derived from archivedAt. Keep SKU unique after archive.         | Unique SKU, categoryId, supplierId and (createdAt,id) for stable pages      |
| StockMovement | Type IN/OUT/ADJUSTMENT, signed delta, reason and createdAt. Each row links one actor and product. previousQuantity + delta = updatedQuantity; quantities stay nonnegative. The seed appends movement rows; the movement API is append-only. | (productId,createdAt,id) for product history and (createdAt,id) for reports |
| AuditLog      | Nullable actor for system actions, action, entityType, entityId, allowlisted JSON metadata, createdAt. Entity reference is polymorphic; keep historical identifiers.                                                                        | (entityType,entityId,createdAt) and (createdAt,id)                          |
| RefreshToken  | Digest of high-entropy secret, userId, familyId, issuedAt, expiresAt, revokedAt. Rotation stores a replacement in the same family. Retain consumed rows through replay-detection window.                                                    | Unique digest and familyId for revocation; expiry for cleanup               |

## Database invariants

Use primary keys for identity; foreign keys with restricted deletion keep catalog and actor references valid. Phase 4 prevents archiving a category or supplier with active products. Within assignment/archive transactions, serialize parent-status checks against concurrent writes by locking referenced parents in a consistent order. Require active references on create and reassignment. Archive a product only at zero balance so available stock cannot disappear from dashboard totals.

The migration installs SQL CHECK constraints for nonnegative prices, quantity and reorderLevel; require nonzero movement deltas, correct signs for IN/OUT, nonnegative beginning and ending balances and arithmetic consistency. Strict validation catches ordinary mistakes earlier. Database uniqueness remains the arbiter if two requests race to create one SKU.

## Schema and enforcement

From Product in schema.prisma:

```prisma
sku          String   @unique
costPrice    Decimal  @db.Decimal(14, 2)
categoryId   String   @db.Uuid
category     Category @relation(fields: [categoryId], references: [id], onDelete: Restrict)
```

PostgreSQL enforces unique SKUs and a real parent category. Many products share one category row, so renaming a category changes one record. Supplier contact details and user identity likewise live in their own tables. Normalizing these facts reduces duplicate updates. Product.quantity is a deliberate stored summary; the ledger preserves its derivation. Numeric(14,2) stores base-ten cents/paise exactly. Use Prisma Decimal or SQL for arithmetic, and format only at presentation. JavaScript binary floating-point can round intermediate monetary calculations.

Every model has a UUID primary key with a database-generated default. The composite movement index starts with productId and then createdAt and id to support ordered history. Secondary indexes improve lookup costs at the expense of writes and storage. The SQL migration adds a case-insensitive category name index, canonical email/SKU checks and the archive-empty check alongside Prisma's foreign keys. AuditLog.entityId is intentionally polymorphic; its actorId has a foreign key. Archiving and deactivation columns already exist. The catalog endpoints implement archive and concurrent parent-state checks.

## Implemented seed and durability

`seedDemo` in [demo-data.js](../backend/prisma/demo-data.js) acquires a transaction-scoped advisory lock before reading a version marker in AuditLog. If present it returns immediately; if absent it creates the complete fixture and marker in a single transaction. Colliding pre-existing rows cause rollback. The seed never truncates tables or overwrites user edits. `recordSeedMovement` reads the locked row, updates Product.quantity and inserts an attributed movement on that transaction client. Source data is in catalog.js. Six fictional suppliers cover six categories and 36 saleable items. The 78 events include opening receipts, dispatches and cycle-count adjustments. The reusable [SQL reconciliation](../backend/prisma/verify-ledger.sql) checks continuity, signed sums and last balances, including products without a ledger. The fixture uses distinct event timestamps per product.

ACID here means the whole seed commits together (atomicity), constraints govern valid rows (consistency), competing writers cannot take the same exclusive row lock at once (isolation), and committed PostgreSQL data survives a container replacement that reuses the named volume (durability). The volume is storage, not a backup. Whole-ledger continuity across rows depends on the transaction writer; arbitrary direct SQL can bypass it. Deployment backups, API-level retries and the production stock service are later work.

## Historical design notes

The following records earlier proposals. For implemented behavior see [current reference](PROJECT_REFERENCE.md) and [request flows](REQUEST_FLOWS.md).

### Planned inventory service

For stock-out, open a transaction at READ COMMITTED, lock the target product with a parameterized SELECT FOR UPDATE, check active status and compute the next balance from the locked row. An adjustment sets a counted target and records its signed difference. Reject a no-op adjustment. Update Product, append StockMovement and write the audit entry on the same transaction client, then commit. Keep the lock short. Retry recognized deadlock/write-conflict rollbacks a bounded number of times; never blindly replay an operation after an ambiguous commit or lost HTTP response.

With one unit on hand, two independent reads can each see one. Serializing the read and write under the lock makes the second caller observe zero, even across API processes. A thrown error after updating Product must also roll back that update. Apply the same rules to demo opening stock, and create a product plus its nonzero opening movement atomically once that option ships. A zero opening balance needs no movement.

## Reporting definitions

Use active products for current totals. Low means 0 < quantity ≤ reorderLevel. Out means quantity = 0. Valuation is the sum of quantity × costPrice. Stock-in/out trends group IN and OUT by UTC day; show adjustments separately when reconciling ledger changes. Movement history includes archived products. Return decimal amounts as strings. The installed indexes should be checked against actual query plans once representative data exists.
