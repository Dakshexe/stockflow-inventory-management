import { createHash } from 'node:crypto';
import { db } from '../config/database.js';
import { lockRow } from '../repositories/catalog.js';
import { append, priorRequest } from '../repositories/stock.js';
import { fault } from '../utils/security.js';
import { maxQuantity } from '../validators/stock.js';

/** UUIDv8 application-defined identity: 122 digest bits, namespaced to this actor and request key. */
function requestId(actor, key) {
  const bytes = createHash('sha256')
    .update('stockflow:stock:v1:' + actor + ':' + key)
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6] & 15) | 128;
  bytes[8] = (bytes[8] & 63) | 128;
  return bytes
    .toString('hex')
    .replace(/^(........)(....)(....)(....)(............)$/, '$1-$2-$3-$4-$5');
}
function sameRequest(m, type, input) {
  return (
    m.type === type &&
    m.productId === input.productId &&
    m.reason === input.reason &&
    (type === 'ADJUSTMENT'
      ? m.previousQuantity === input.expectedQuantity &&
        m.updatedQuantity === input.targetQuantity
      : Math.abs(m.delta) === input.quantity)
  );
}
/** Key lock first, product lock second. All reads and writes inside the callback use tx. */
export async function changeStock(type, input, actorId, key) {
  try {
    return await db.$transaction(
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
  } catch (error) {
    if (error.code === 'P2034') throw fault(409, 'CONCURRENT_CHANGE');
    throw error;
  }
}
