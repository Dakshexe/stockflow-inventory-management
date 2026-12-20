import { z } from 'zod';
export const maxQuantity = 2147483647;
export const stockId = z.uuid().transform((v) => v.toLowerCase());
const units = z.int().min(0).max(maxQuantity);
const base = {
  productId: stockId,
  reason: z
    .string()
    .trim()
    .min(3)
    .max(500)
    .refine((v) => !v.includes('\0')),
};
export const changeSchema = z.strictObject({
  ...base,
  quantity: units.positive(),
});
export const adjustSchema = z.strictObject({
  ...base,
  targetQuantity: units,
  expectedQuantity: units,
});
const pageNumber = (max) =>
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.int().max(max));
const instant = z.iso
  .datetime({ offset: true })
  .transform((v) => new Date(v))
  .pipe(z.date());
export const historySchema = z
  .strictObject({
    productId: stockId.optional(),
    actorId: stockId.optional(),
    type: z.enum(['IN', 'OUT', 'ADJUSTMENT']).optional(),
    from: instant.optional(),
    to: instant.optional(),
    q: z
      .string()
      .trim()
      .min(1)
      .max(160)
      .refine((v) => !v.includes('\0'))
      .optional(),
    sortBy: z
      .enum(['createdAt', 'delta', 'updatedQuantity'])
      .default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
    page: pageNumber(1000000).default(1),
    pageSize: pageNumber(100).default(25),
  })
  .refine((v) => !v.from || !v.to || v.from < v.to);
