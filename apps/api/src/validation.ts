import { z } from "zod";

const mongoIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Identificador inválido.");
const emailSchema = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const slugSchema = z
  .string()
  .trim()
  .min(3)
  .max(48)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use letras minúsculas, números e hífens.");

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
  sortOrder: z.number().int().min(0).max(10000).optional(),
  imageUrl: z.string().url().max(2048).nullable().optional(),
  active: z.boolean().optional(),
  available: z.boolean().optional(),
});

export const tableSchema = z.object({
  name: z.string().trim().min(1).max(40),
  active: z.boolean().optional(),
});

export const mergeTablesSchema = z.object({
  tableIds: z.array(mongoIdSchema).min(2).max(20),
}).superRefine(({ tableIds }, context) => {
  if (new Set(tableIds).size !== tableIds.length) {
    context.addIssue({ code: "custom", path: ["tableIds"], message: "Selecione mesas diferentes." });
  }
});

export const restaurantSettingsSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(2000).nullable().optional(),
  logoUrl: z.string().trim().url().max(2048).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  email: emailSchema.nullable().optional(),
  receivingOrders: z.boolean().optional(),
  menuMessage: z.string().trim().max(500).nullable().optional(),
  estimatedPreparationMinutes: z.number().int().min(1).max(180).nullable().optional(),
});

export const reorderCategoriesSchema = z.object({
  ids: z.array(mongoIdSchema).min(1).max(200),
}).superRefine(({ ids }, context) => {
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: "custom", path: ["ids"], message: "A lista não pode conter categorias repetidas." });
  }
});

export const reorderProductsSchema = z.object({
  categoryId: mongoIdSchema,
  ids: z.array(mongoIdSchema).min(1).max(500),
}).superRefine(({ ids }, context) => {
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: "custom", path: ["ids"], message: "A lista não pode conter produtos repetidos." });
  }
});

export const dashboardQuerySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export const ordersExportQuerySchema = dashboardQuerySchema.extend({
  status: z.enum(["RECEIVED", "PREPARING", "READY", "DELIVERED", "CANCELLED"]).optional(),
});

export const kitchenOrdersQuerySchema = z.object({
  status: z
    .enum(["active", "all", "RECEIVED", "PREPARING", "READY", "DELIVERED", "CANCELLED"])
    .optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export const updateOrderStatusSchema = z
  .object({
    status: z.enum(["PREPARING", "READY", "DELIVERED", "CANCELLED"]),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .superRefine((input, context) => {
    if (input.status === "CANCELLED" && !input.reason) {
      context.addIssue({
        code: "custom",
        path: ["reason"],
        message: "Informe o motivo do cancelamento.",
      });
    }
    if (input.status !== "CANCELLED" && input.reason !== undefined) {
      context.addIssue({
        code: "custom",
        path: ["reason"],
        message: "O motivo só pode ser informado ao cancelar um pedido.",
      });
    }
  });

export const publicMenuParamsSchema = z.object({
  slug: slugSchema,
  tableId: mongoIdSchema,
});

export const tableMergeRequestSchema = z.object({
  targetTableId: mongoIdSchema,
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
