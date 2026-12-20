-- Read-only. Every balance starts at zero, chains to the next row and ends at Product.quantity.
WITH history AS (
  SELECT m.*,
    lag("updatedQuantity", 1, 0) OVER (PARTITION BY "productId" ORDER BY "createdAt", id) AS prior,
    row_number() OVER (PARTITION BY "productId" ORDER BY "createdAt" DESC, id DESC) AS newest
  FROM "StockMovement" m
), ledger AS (
  SELECT "productId", sum(delta) AS total,
    max("updatedQuantity") FILTER (WHERE newest = 1) AS last_balance,
    bool_and(prior = "previousQuantity" AND "previousQuantity"::bigint + delta = "updatedQuantity") AS continuous
  FROM history GROUP BY "productId"
)
SELECT p.sku, p.quantity, l.total, l.last_balance
FROM "Product" p LEFT JOIN ledger l ON l."productId" = p.id
WHERE p.quantity <> coalesce(l.total, 0) OR p.quantity <> coalesce(l.last_balance, 0)
   OR l.continuous IS FALSE
ORDER BY p.sku;
