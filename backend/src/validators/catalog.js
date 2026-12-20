import { z } from 'zod';
const text = (max) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((v) => !v.includes('\0'));
const name = text(160),
  description = text(2000),
  id = z.uuid();
const decimal = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/;
const money = z
  .union([z.string(), z.number()])
  .transform(String)
  .pipe(z.string().regex(decimal));
export const createSchemas = {
  product: z.strictObject({
    name,
    description,
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .max(64)
      .regex(/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/),
    categoryId: id,
    supplierId: id,
    costPrice: money,
    sellingPrice: money,
    reorderLevel: z.int().min(0).max(2147483647),
  }),
  category: z.strictObject({ name, description }),
  supplier: z.strictObject({
    name,
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[\d ()-]{7,30}$/)
      .refine((v) => v.replace(/\D/g, '').length >= 7),
    contactPerson: text(160),
    address: text(500),
  }),
};
export const patchSchemas = Object.fromEntries(
  Object.entries(createSchemas).map(([key, schema]) => [
    key,
    schema.partial().refine((v) => Object.keys(v).length > 0),
  ]),
);
const integer = (max) =>
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.int().max(max));
export const sortFields = {
  product: [
    'name',
    'sku',
    'quantity',
    'costPrice',
    'sellingPrice',
    'reorderLevel',
    'createdAt',
    'updatedAt',
  ],
  category: ['name', 'createdAt', 'updatedAt'],
  supplier: ['name', 'createdAt', 'updatedAt'],
};
export const listSchemas = Object.fromEntries(
  Object.entries(sortFields).map(([kind, fields]) => [
    kind,
    z.strictObject({
      q: text(160).optional(),
      status: z.enum(['active', 'archived', 'all']).default('active'),
      sortBy: z.enum(fields).default('name'),
      sortOrder: z.enum(['asc', 'desc']).default('asc'),
      page: integer(1000000).default(1),
      pageSize: integer(100).default(25),
      ...(kind === 'product'
        ? {
            categoryId: id.optional(),
            supplierId: id.optional(),
            stockStatus: z.enum(['low', 'out', 'in-stock']).optional(),
          }
        : {}),
    }),
  ]),
);
export const idSchema = id;
