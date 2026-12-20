import { db } from '../config/database.js';
import { fault } from '../utils/security.js';
import * as repo from '../repositories/catalog.js';
export async function get(kind, id) {
  const row = await repo.find(kind, id);
  if (!row) throw fault(404, 'NOT_FOUND');
  return row;
}
export async function list(kind, query) {
  const [data, total] = await repo.list(kind, query);
  const { page, pageSize } = query;
  return {
    data,
    meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  };
}
/** Serialize archive against stock writes and parent assignment; commit the audit with the change. */
export async function mutate(kind, id, input, actorId, action) {
  try {
    return await db.$transaction(async (tx) => {
      const archive = action === 'ARCHIVE';
      if (id) {
        const row = await repo.lockRow(tx, kind, id);
        if (!row) throw fault(404, 'NOT_FOUND');
        if (row.archivedAt) {
          if (archive) return;
          throw fault(409, 'ALREADY_ARCHIVED');
        }
        if (archive && kind === 'product' && row.quantity !== 0)
          throw fault(409, 'PRODUCT_HAS_STOCK');
        if (
          archive &&
          kind !== 'product' &&
          (await repo.activeReferences(tx, kind, id))
        )
          throw fault(409, 'ACTIVE_PRODUCT_REFERENCE');
      }
      if (kind === 'product' && !archive) {
        for (const parent of ['category', 'supplier']) {
          const parentId = input[parent + 'Id'];
          if (!parentId) continue;
          const row = await repo.lockRow(tx, parent, parentId, true);
          if (!row) throw fault(400, 'INVALID_' + parent.toUpperCase());
          if (row.archivedAt)
            throw fault(409, 'ARCHIVED_' + parent.toUpperCase());
        }
      }
      const data = archive ? { archivedAt: new Date() } : input;
      const result = await repo.save(tx, kind, id, data);
      await repo.auditMutation(
        tx,
        kind,
        result.id,
        actorId,
        action,
        Object.keys(data),
      );
      return result;
    });
  } catch (error) {
    if (error.code === 'P2002')
      throw fault(409, kind === 'product' ? 'DUPLICATE_SKU' : 'DUPLICATE_NAME');
    if (error.code === 'P2003') throw fault(409, 'REFERENCE_CONFLICT');
    if (error.code === 'P2034') throw fault(409, 'CONCURRENT_CHANGE');
    throw error;
  }
}
