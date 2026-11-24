import { Router } from "express";
import { Types } from "mongoose";
import { requireAuth, requireRoles } from "../auth.js";
import { HttpError } from "../errors.js";
import { OrderModel, OrderStatus, UserRole } from "../models.js";
import {
  kitchenOrdersQuerySchema,
  updateOrderStatusSchema,
  uuidParamSchema,
} from "../validation.js";
import {
  canRoleRequestOrderStatus,
  canTransitionOrderStatus,
} from "../order-workflow.js";

export const kitchenRouter = Router();

kitchenRouter.use(
  requireAuth,
  requireRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.KITCHEN, UserRole.SERVER),
);

interface KitchenOrderRow {
  _id: Types.ObjectId;
  publicNumber: number;
  tableName: string;
  status: string;
  totalCents: number;
  createdAt: Date;
  items: Array<{
    productName: string;
    unitPriceCents: number;
    quantity: number;
    note?: string;
  }>;
}

kitchenRouter.get("/orders", async (request, response) => {
  const { status = "active", date } = kitchenOrdersQuerySchema.parse(request.query);
  const filter: Record<string, unknown> = {
    restaurantId: new Types.ObjectId(request.auth!.restaurantId),
  };

  if (status === "active") {
    filter.status = {
      $in: [OrderStatus.RECEIVED, OrderStatus.PREPARING, OrderStatus.READY],
    };
  } else if (status !== "all") {
    filter.status = status;
  }

  if (date) {
    const start = new Date(`${date}T00:00:00.000Z`);
    if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== date) {
      throw new HttpError(400, "INVALID_DATE", "Informe uma data valida.");
    }
    filter.createdAt = {
      $gte: start,
      $lt: new Date(start.getTime() + 24 * 60 * 60 * 1000),
    };
  }

  const orders = await OrderModel.aggregate<KitchenOrderRow>([
    { $match: filter },
    { $sort: { createdAt: 1 } },
    { $limit: 100 },
    {
      $project: {
        publicNumber: 1,
        tableName: 1,
        status: 1,
        totalCents: 1,
        items: 1,
        createdAt: 1,
      },
    },
  ]);

  response.json({
    data: orders.map((order) => {
      if (!(order.createdAt instanceof Date)) {
        throw new Error("Order creation timestamp is missing.");
      }
      return {
        id: order._id.toString(),
        publicNumber: order.publicNumber,
        tableName: order.tableName,
        status: order.status,
        totalCents: order.totalCents,
        createdAt: order.createdAt.toISOString(),
        items: order.items.map((item) => ({
          productName: item.productName,
          unitPriceCents: item.unitPriceCents,
          quantity: item.quantity,
          note: item.note ?? "",
        })),
      };
    }),
  });
});

kitchenRouter.get("/orders/:id", async (request, response) => {
  const { id } = uuidParamSchema.parse(request.params);
  const order = await OrderModel.findOne({
    _id: id,
    restaurantId: request.auth!.restaurantId,
  }).select("publicNumber tableName status totalCents items statusHistory createdAt");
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
      tableName: order.tableName,
      status: order.status,
      totalCents: order.totalCents,
      createdAt: createdAt.toISOString(),
      items: order.items.map((item) => ({
        productName: item.productName,
        unitPriceCents: item.unitPriceCents,
        quantity: item.quantity,
        note: item.note ?? "",
      })),
      statusHistory: order.statusHistory.map((entry) => ({
        status: entry.status,
        actorName: entry.actorName ?? null,
        reason: entry.reason ?? null,
        createdAt: entry.createdAt.toISOString(),
      })),
    },
  });
});

kitchenRouter.patch("/orders/:id/status", async (request, response) => {
  const { id } = uuidParamSchema.parse(request.params);
  const input = updateOrderStatusSchema.parse(request.body);
  const auth = request.auth!;

  if (!canRoleRequestOrderStatus(auth.role, input.status)) {
    throw new HttpError(403, "FORBIDDEN", "Seu perfil não pode executar esta ação.");
  }

  const order = await OrderModel.findOne({
    _id: id,
    restaurantId: auth.restaurantId,
  }).select("_id status");
  if (!order) {
    throw new HttpError(404, "ORDER_NOT_FOUND", "Pedido não encontrado.");
  }
  if (!canTransitionOrderStatus(order.status, input.status, auth.role)) {
    throw new HttpError(409, "INVALID_ORDER_TRANSITION", "Esta transição de status não é permitida.");
  }

  const updatedOrder = await OrderModel.findOneAndUpdate(
    {
      _id: order._id,
      restaurantId: auth.restaurantId,
      status: order.status,
    },
    {
      $set: { status: input.status },
      $push: {
        statusHistory: {
          status: input.status,
          actorId: new Types.ObjectId(auth.id),
          actorName: auth.name,
          reason: input.reason,
        },
      },
    },
    { returnDocument: "after", runValidators: true },
  ).select("publicNumber tableName status totalCents items statusHistory createdAt");

  if (!updatedOrder) {
    throw new HttpError(409, "ORDER_STATUS_CHANGED", "O pedido foi atualizado por outra pessoa. Atualize a fila.");
  }

  const createdAt = updatedOrder.get("createdAt");
  if (!(createdAt instanceof Date)) {
    throw new Error("Order creation timestamp is missing.");
  }

  response.json({
    data: {
      id: updatedOrder.id,
      publicNumber: updatedOrder.publicNumber,
      tableName: updatedOrder.tableName,
      status: updatedOrder.status,
      totalCents: updatedOrder.totalCents,
      createdAt: createdAt.toISOString(),
      items: updatedOrder.items.map((item) => ({
        productName: item.productName,
        unitPriceCents: item.unitPriceCents,
        quantity: item.quantity,
        note: item.note ?? "",
      })),
      statusHistory: updatedOrder.statusHistory.map((entry) => ({
        status: entry.status,
        actorName: entry.actorName ?? null,
        reason: entry.reason ?? null,
        createdAt: entry.createdAt.toISOString(),
      })),
    },
  });
});
