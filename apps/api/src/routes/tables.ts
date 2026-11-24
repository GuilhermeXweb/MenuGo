import { Router } from "express";
import { Types } from "mongoose";
import { requireAuth, requireRoles, managementRoles } from "../auth.js";
import { DiningTableModel, OrderModel, OrderStatus, UserRole } from "../models.js";
import { HttpError } from "../errors.js";
import { tableSchema, uuidParamSchema } from "../validation.js";

export const tablesRouter = Router();

tablesRouter.use(requireAuth);

tablesRouter.get(
  "/accounts",
  requireRoles(...managementRoles, UserRole.SERVER),
  async (request, response) => {
    const restaurantId = new Types.ObjectId(request.auth!.restaurantId);
    const tables = await DiningTableModel.find({ restaurantId, active: true })
      .select("name accountClosedAt")
      .sort({ name: 1 });
    if (tables.length === 0) {
      response.json({ data: [] });
      return;
    }

    const firstAccountStart = tables.reduce((earliest, table) => {
      const start = table.accountClosedAt ?? new Date(0);
      return start < earliest ? start : earliest;
    }, new Date());
    const orders = await OrderModel.find({
      restaurantId,
      tableId: { $in: tables.map((table) => table._id) },
      createdAt: { $gt: firstAccountStart },
    })
      .select("tableId publicNumber status totalCents createdAt")
      .sort({ createdAt: 1 });

    response.json({
      data: tables.map((table) => {
        const closedAt = table.accountClosedAt ?? null;
        const tableOrders = orders.filter(
          (order) => {
            const createdAt = order.get("createdAt");
            if (!(createdAt instanceof Date)) {
              throw new Error("Order creation timestamp is missing.");
            }
            return order.tableId.toString() === table.id && (!closedAt || createdAt > closedAt);
          },
        );
        const billableOrders = tableOrders.filter(
          (order) => order.status !== OrderStatus.CANCELLED,
        );
        return {
          tableId: table.id,
          tableName: table.name,
          closedAt: closedAt?.toISOString() ?? null,
          orders: tableOrders.map((order) => {
            const createdAt = order.get("createdAt");
            if (!(createdAt instanceof Date)) {
              throw new Error("Order creation timestamp is missing.");
            }
            return {
              id: order.id,
              publicNumber: order.publicNumber,
              status: order.status,
              totalCents: order.totalCents,
              createdAt: createdAt.toISOString(),
            };
          }),
          orderCount: billableOrders.length,
          totalCents: billableOrders.reduce((total, order) => total + order.totalCents, 0),
        };
      }),
    });
  },
);

tablesRouter.post(
  "/:id/close-account",
  requireRoles(...managementRoles, UserRole.SERVER),
  async (request, response) => {
    const { id } = uuidParamSchema.parse(request.params);
    const restaurantId = request.auth!.restaurantId;
    const table = await DiningTableModel.findOne({ _id: id, restaurantId }).select(
      "accountClosedAt",
    );
    if (!table) {
      throw new HttpError(404, "NOT_FOUND", "Mesa não encontrada.");
    }

    const accountStart = table.accountClosedAt ?? new Date(0);
    const orders = await OrderModel.find({
      restaurantId,
      tableId: table._id,
      createdAt: { $gt: accountStart },
    }).select("status totalCents");
    const billableOrders = orders.filter(
      (order) => order.status !== OrderStatus.CANCELLED,
    );
    const closedAt = new Date();
    const previousClosedAt = table.accountClosedAt;
    const updatedTable = await DiningTableModel.findOneAndUpdate(
      { _id: table._id, restaurantId, accountClosedAt: previousClosedAt ?? null },
      {
        $set: { accountClosedAt: closedAt },
        $push: {
          accountClosures: {
            closedAt,
            closedById: new Types.ObjectId(request.auth!.id),
            closedByName: request.auth!.name,
            orderCount: billableOrders.length,
            totalCents: billableOrders.reduce((total, order) => total + order.totalCents, 0),
          },
        },
      },
      { returnDocument: "after", runValidators: true },
    ).select("accountClosedAt accountClosures");

    if (!updatedTable) {
      throw new HttpError(409, "ACCOUNT_ALREADY_CLOSED", "A comanda foi fechada por outra pessoa. Atualize a tela.");
    }

    response.json({
      data: {
        tableId: id,
        closedAt: closedAt.toISOString(),
        closedBy: request.auth!.name,
        orderCount: billableOrders.length,
        totalCents: billableOrders.reduce((total, order) => total + order.totalCents, 0),
        notice: "Fechamento manual registrado. Isso não comprova pagamento bancário.",
        closureCount: updatedTable.accountClosures.length,
      },
    });
  },
);

tablesRouter.get("/", requireRoles(...managementRoles), async (request, response) => {
  const tables = await DiningTableModel.find({
    restaurantId: request.auth!.restaurantId,
  }).sort({ name: 1 });
  response.json({ data: tables });
});

tablesRouter.post("/", requireRoles(...managementRoles), async (request, response) => {
  const input = tableSchema.parse(request.body);
  const table = await DiningTableModel.create({
    ...input,
    restaurantId: request.auth!.restaurantId,
  });
  response.status(201).json({ data: table });
});

tablesRouter.patch("/:id", requireRoles(...managementRoles), async (request, response) => {
  const { id } = uuidParamSchema.parse(request.params);
  const input = tableSchema.partial().parse(request.body);
  if (Object.keys(input).length === 0) {
    throw new HttpError(400, "EMPTY_UPDATE", "Informe ao menos um campo para atualizar.");
  }

  const table = await DiningTableModel.findOneAndUpdate(
    { _id: id, restaurantId: request.auth!.restaurantId },
    { $set: input },
    { returnDocument: "after", runValidators: true },
  );
  if (!table) {
    throw new HttpError(404, "NOT_FOUND", "Mesa não encontrada.");
  }
  response.json({ data: table });
});

tablesRouter.delete("/:id", requireRoles(...managementRoles), async (request, response) => {
  const { id } = uuidParamSchema.parse(request.params);
  const restaurantId = request.auth!.restaurantId;
  const table = await DiningTableModel.findOne({ _id: id, restaurantId }).select(
    "accountClosures",
  );
  if (!table) {
    throw new HttpError(404, "NOT_FOUND", "Mesa não encontrada.");
  }

  const hasOrders = await OrderModel.exists({ restaurantId, tableId: id });
  if (hasOrders || table.accountClosures.length > 0) {
    throw new HttpError(
      409,
      "TABLE_HAS_HISTORY",
      "Mesas com pedidos ou fechamentos de comanda registrados não podem ser apagadas. Desative a mesa para preservar o histórico.",
    );
  }

  await DiningTableModel.deleteOne({ _id: id, restaurantId });
  response.status(204).end();
});
