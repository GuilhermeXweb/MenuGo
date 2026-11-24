import { createHash, randomUUID } from "node:crypto";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { DiningTableModel, OrderModel, OrderSequenceModel, ProductModel, CategoryModel, RestaurantModel, OrderStatus } from "../models.js";
import { HttpError } from "../errors.js";
import { createOrderSchema, trackingParamsSchema } from "../validation.js";

export const ordersRouter = Router();

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

async function nextOrderNumber(restaurantId: string): Promise<number> {
  try {
    const sequence = await OrderSequenceModel.findOneAndUpdate(
      { restaurantId },
      { $inc: { value: 1 } },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
    );
    if (!sequence) {
      throw new Error("Unable to allocate an order number.");
    }
    return sequence.value;
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }
    const sequence = await OrderSequenceModel.findOneAndUpdate(
      { restaurantId },
      { $inc: { value: 1 } },
      { returnDocument: "after", upsert: false },
    );
    if (!sequence) {
      throw new Error("Unable to allocate an order number after a concurrent insert.");
    }
    return sequence.value;
  }
}

function serializeOrder(order: { toJSON: () => Record<string, unknown> }) {
  const data = order.toJSON();
  data.table = { name: data.tableName };
  delete data.tableName;
  delete data.restaurantId;
  delete data.tableId;
  delete data.idempotencyKey;
  delete data.idempotencyHash;
  if (Array.isArray(data.items)) {
    data.items = (data.items as Array<Record<string, unknown>>).map((item) => ({
      productName: item.productName,
      unitPriceCents: item.unitPriceCents,
      quantity: item.quantity,
      note: item.note ?? "",
    }));
  }
  if (Array.isArray(data.statusHistory)) {
    data.statusHistory = (data.statusHistory as Array<Record<string, unknown>>).map((entry) => ({
      status: entry.status,
      createdAt: entry.createdAt,
    }));
  }
  return data;
}

ordersRouter.get("/:trackingToken", async (request, response) => {
  const { trackingToken } = trackingParamsSchema.parse(request.params);
  const order = await OrderModel.findOne({ trackingToken }).select(
    "publicNumber tableName status totalCents estimatedPreparationMinutes items statusHistory createdAt",
  );
  if (!order) {
    throw new HttpError(404, "ORDER_NOT_FOUND", "Pedido não encontrado.");
  }

  const createdAt = order.get("createdAt");
  if (!(createdAt instanceof Date)) {
    throw new Error("Order creation timestamp is missing.");
  }

  response.json({
    data: {
      id: order.id,
      publicNumber: order.publicNumber,
      table: { name: order.tableName },
      status: order.status,
      totalCents: order.totalCents,
      estimatedPreparationMinutes: order.estimatedPreparationMinutes ?? null,
      createdAt: createdAt.toISOString(),
      items: order.items.map((item) => ({
        productName: item.productName,
        unitPriceCents: item.unitPriceCents,
        quantity: item.quantity,
        note: item.note ?? "",
      })),
      statusHistory: order.statusHistory.map((entry) => ({
        status: entry.status,
        createdAt: entry.createdAt.toISOString(),
      })),
    },
  });
});

ordersRouter.post(
  "/",
  rateLimit({
    windowMs: 60 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }),
  async (request, response) => {
    const input = createOrderSchema.parse(request.body);
    const idempotencyKey = request.get("Idempotency-Key");
    if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
      throw new HttpError(
        400,
        "IDEMPOTENCY_KEY_REQUIRED",
        "Envie um Idempotency-Key com 8 a 128 caracteres.",
      );
    }

    const requestHash = createHash("sha256")
      .update(
        JSON.stringify({
          tableId: input.tableId,
          items: input.items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            note: item.note ?? "",
          })),
        }),
      )
      .digest("hex");

    const table = await DiningTableModel.findById(input.tableId).select(
      "restaurantId name active",
    );
    if (!table || !table.active) {
      throw new HttpError(400, "INVALID_TABLE", "A mesa não existe ou está desativada.");
    }

    const existing = await OrderModel.findOne({
      restaurantId: table.restaurantId,
      idempotencyKey,
    });
    if (existing) {
      if (existing.idempotencyHash !== requestHash) {
        throw new HttpError(
          409,
          "IDEMPOTENCY_KEY_REUSED",
          "Esta chave já foi usada para outro conteúdo de pedido.",
        );
      }
      response.status(200).json({ data: serializeOrder(existing), duplicate: true });
      return;
    }

    const restaurant = await RestaurantModel.findById(table.restaurantId).select(
      "receivingOrders estimatedPreparationMinutes",
    );
    if (!restaurant || !restaurant.receivingOrders) {
      throw new HttpError(409, "ORDERS_PAUSED", "Este restaurante não está recebendo pedidos.");
    }

    const productIds = input.items.map((item) => item.productId);
    const products = await ProductModel.find({
      _id: { $in: productIds },
      restaurantId: table.restaurantId,
      active: true,
      available: true,
    });
    if (products.length !== new Set(productIds).size) {
      throw new HttpError(
        409,
        "PRODUCT_UNAVAILABLE",
        "Um ou mais produtos não estão disponíveis para pedido.",
      );
    }
    const productById = new Map(products.map((product) => [product.id, product]));
    if (
      input.items.some(
        (item) =>
          item.expectedPriceCents !== undefined &&
          productById.get(item.productId)?.priceCents !== item.expectedPriceCents,
      )
    ) {
      throw new HttpError(
        409,
        "PRICE_CHANGED",
        "O preço de um produto mudou. Atualize o cardápio antes de confirmar.",
      );
    }

    const activeCategories = await CategoryModel.find({
      _id: { $in: products.map((product) => product.categoryId) },
      restaurantId: table.restaurantId,
      active: true,
    }).select("_id");
    const activeCategoryIds = new Set(activeCategories.map((category) => category.id));
    if (products.some((product) => !activeCategoryIds.has(product.categoryId.toString()))) {
      throw new HttpError(
        409,
        "PRODUCT_UNAVAILABLE",
        "Um ou mais produtos não estão disponíveis para pedido.",
      );
    }

    const totalCents = input.items.reduce((total, item) => {
      const product = productById.get(item.productId)!;
      return total + product.priceCents * item.quantity;
    }, 0);
    if (!Number.isSafeInteger(totalCents) || totalCents > 2_147_483_647) {
      throw new HttpError(400, "ORDER_TOTAL_TOO_LARGE", "O total do pedido excede o limite permitido.");
    }

    const publicNumber = await nextOrderNumber(table.restaurantId.toString());
    try {
      const order = await OrderModel.create({
        restaurantId: table.restaurantId,
        tableId: table._id,
        tableName: table.name,
        publicNumber,
        trackingToken: randomUUID(),
        idempotencyKey,
        idempotencyHash: requestHash,
        status: OrderStatus.RECEIVED,
        totalCents,
        estimatedPreparationMinutes: restaurant.estimatedPreparationMinutes ?? null,
        items: input.items.map((item) => {
          const product = productById.get(item.productId)!;
          return {
            productId: product._id,
            productName: product.name,
            unitPriceCents: product.priceCents,
            quantity: item.quantity,
            note: item.note,
          };
        }),
        statusHistory: [{ status: OrderStatus.RECEIVED }],
      });

      response.status(201).json({ data: serializeOrder(order), duplicate: false });
    } catch (error) {
      if (!isDuplicateKeyError(error)) {
        throw error;
      }

      const duplicate = await OrderModel.findOne({
        restaurantId: table.restaurantId,
        idempotencyKey,
      });
      if (duplicate?.idempotencyHash === requestHash) {
        response.status(200).json({ data: serializeOrder(duplicate), duplicate: true });
        return;
      }
      if (duplicate) {
        throw new HttpError(
          409,
          "IDEMPOTENCY_KEY_REUSED",
          "Esta chave já foi usada para outro conteúdo de pedido.",
        );
      }
      throw error;
    }
  },
);
