import { z } from "zod";

const mongoIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Identificador invalido.");
const emailSchema = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const slugSchema = z
  .string()
  .trim()
  .min(3)
  .max(48)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use letras minusculas, numeros e hifens.");

export const registerSchema = z.object({
  restaurantName: z.string().trim().min(2).max(100),
  slug: slugSchema,
  ownerName: z.string().trim().min(2).max(100),
  email: emailSchema,
  password: z.string().min(8).max(72),
  phone: z.string().trim().max(30).optional(),
});

export const loginSchema = z.object({
  restaurantSlug: slugSchema,
  email: emailSchema,
  password: z.string().min(1).max(72),
});

export const categorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  active: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10000).optional(),
});

export const productSchema = z.object({
  categoryId: mongoIdSchema,
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).nullable().optional(),
  priceCents: z.number().int().min(0).max(100_000_000),
  imageUrl: z.string().url().max(2048).nullable().optional(),
  active: z.boolean().optional(),
  available: z.boolean().optional(),
});

export const tableSchema = z.object({
  name: z.string().trim().min(1).max(40),
  active: z.boolean().optional(),
});

export const restaurantSettingsSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(2000).nullable().optional(),
  logoUrl: z.string().trim().url().max(2048).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  email: emailSchema.nullable().optional(),
  receivingOrders: z.boolean().optional(),
  menuMessage: z.string().trim().max(500).nullable().optional(),
});

export const dashboardQuerySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export const publicMenuParamsSchema = z.object({
  slug: slugSchema,
  tableId: mongoIdSchema,
});

export const trackingParamsSchema = z.object({
  trackingToken: z.string().uuid(),
});

export const createOrderSchema = z.object({
  tableId: mongoIdSchema,
  items: z
    .array(
      z.object({
        productId: mongoIdSchema,
        quantity: z.number().int().min(1).max(99),
        note: z.string().trim().max(300).optional(),
        expectedPriceCents: z.number().int().min(0).max(100_000_000).optional(),
      }),
    )
    .min(1)
    .max(50),
});

export const uuidParamSchema = z.object({ id: mongoIdSchema });
