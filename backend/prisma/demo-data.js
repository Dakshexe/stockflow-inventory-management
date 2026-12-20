import bcrypt from 'bcrypt';
import { z } from 'zod';
import { db } from '../src/config/database.js';
import {
  databaseUrl,
  requireLocalDatabase,
} from '../src/config/environment.js';
import { catalog, suppliers } from './catalog.js';

const marker = '9a4fa636-c74d-4900-b28b-d6298f05bb2e';

/** Apply one historical delta while holding the product row lock on the caller's transaction. */
export async function recordSeedMovement(
  tx,
  productId,
  actorId,
  type,
  delta,
  reason,
  createdAt,
) {
  const [row] =
    await tx.$queryRaw`SELECT quantity FROM "Product" WHERE id = ${productId}::uuid FOR UPDATE`;
  const updatedQuantity = row.quantity + delta;
  await tx.product.update({
    where: { id: productId },
    data: { quantity: updatedQuantity, updatedAt: createdAt },
  });
  await tx.stockMovement.create({
    data: {
      productId,
      actorId,
      type,
      delta,
      previousQuantity: row.quantity,
      updatedQuantity,
      reason,
      createdAt,
    },
  });
}

/** Install the version-one demo catalog atomically. A committed marker makes later runs read-only. */
export async function seedDemo() {
  requireLocalDatabase(databaseUrl());
  const result = z
    .string()
    .min(16)
    .refine((value) => Buffer.byteLength(value) <= 72)
    .safeParse(process.env.DEMO_PASSWORD);
  if (!result.success)
    throw new Error(
      'Set a local DEMO_PASSWORD of at least 16 characters and at most 72 bytes.',
    );
  const hashes = await Promise.all(
    ['ADMIN', 'MANAGER', 'VIEWER'].map(() => bcrypt.hash(result.data, 12)),
  );
  const day = 86400000;
  const start = new Date(Date.now() - 31 * day);
  return db.$transaction(
    async (tx) => {
      // Serialize two seed processes even when neither can see a completion marker yet.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(734091, 1)`;
      if (await tx.auditLog.findUnique({ where: { id: marker } }))
        return 'already seeded';
      const users = [];
      for (const [i, role] of ['ADMIN', 'MANAGER', 'VIEWER'].entries()) {
        users.push(
          await tx.user.create({
            data: {
              role,
              name: `Demo ${role.toLowerCase()}`,
              email: `${role.toLowerCase()}@stockflow.example`,
              passwordHash: hashes[i],
              createdAt: start,
            },
          }),
        );
      }
      for (const [i, [categoryName, description, items]] of catalog.entries()) {
        const category = await tx.category.create({
          data: { name: categoryName, description, createdAt: start },
        });
        const [name, contactPerson, city] = suppliers[i];
        const supplier = await tx.supplier.create({
          data: {
            name,
            contactPerson,
            address: `Unit ${i + 1}, Industrial Estate, ${city}, India`,
            phone: `+91 00000 0000${i}`,
            email: `orders@supply-${i + 1}.example`,
            createdAt: start,
          },
        });
        for (const [j, [item, costPrice, sellingPrice]] of items.entries()) {
          const number = i * 6 + j + 1;
          const product = await tx.product.create({
            data: {
              sku: `SF-${String(number).padStart(3, '0')}`,
              name: item,
              description: `${categoryName} stock supplied by ${name}; sold as ${item.toLowerCase()}.`,
              categoryId: category.id,
              supplierId: supplier.id,
              costPrice,
              sellingPrice,
              reorderLevel: 8,
              createdAt: start,
            },
          });
          const received = 32 + number;
          const balance = [0, 4, 8, 14, 19, 25][j];
          const eventDate = (offset) =>
            new Date(start.getTime() + (offset + i) * day + j * 60000);
          await recordSeedMovement(
            tx,
            product.id,
            users[0].id,
            'IN',
            received,
            'Opening warehouse receipt',
            eventDate(1),
          );
          await recordSeedMovement(
            tx,
            product.id,
            users[1].id,
            'OUT',
            balance - received,
            'Issued to fulfil dispatch order',
            eventDate(14),
          );
          if (j === 5)
            await recordSeedMovement(
              tx,
              product.id,
              users[1].id,
              'ADJUSTMENT',
              -1,
              'Cycle count correction',
              eventDate(23),
            );
        }
      }
      await tx.auditLog.create({
        data: {
          id: marker,
          actorId: users[0].id,
          action: 'DEMO_SEEDED',
          entityType: 'User',
          entityId: users[0].id,
          metadata: { version: 1 },
        },
      });
      return 'seeded';
    },
    { isolationLevel: 'ReadCommitted', timeout: 60000 },
  );
}
