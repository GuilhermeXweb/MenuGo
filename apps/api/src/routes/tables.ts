import { Router } from "express";
import { Types } from "mongoose";
import { requireAuth, requireRoles, managementRoles } from "../auth.js";
import { DiningTableModel, OrderModel, OrderStatus, TableMergeRequestModel, UserRole } from "../models.js";
import { HttpError } from "../errors.js";
import { mergeTablesSchema, tableSchema, uuidParamSchema } from "../validation.js";

export const tablesRouter = Router();

tablesRouter.use(requireAuth);

tablesRouter.get("/merge-requests", requireRoles(...managementRoles, UserRole.SERVER), async (request, response) => {
  const requests = await TableMergeRequestModel.find({
    restaurantId: request.auth!.restaurantId,
    status: "PENDING",
  }).sort({ createdAt: 1 });
  response.json({ data: requests.map((item) => ({
    id: item.id,
    sourceTableName: item.sourceTableName,
    targetTableName: item.targetTableName,
    createdAt: item.createdAt.toISOString(),
  })) });
});

tablesRouter.post("/merge-requests/:id/approve", requireRoles(...managementRoles, UserRole.SERVER), async (request, response) => {
  const { id } = uuidParamSchema.parse(request.params);
  const mergeRequest = await TableMergeRequestModel.findOne({ _id: id, restaurantId: request.auth!.restaurantId, status: "PENDING" });
  if (!mergeRequest) throw new HttpError(404, "MERGE_REQUEST_NOT_FOUND", "SolicitaÃ§Ã£o nÃ£o encontrada ou jÃ¡ resolvida.");
  const tables = await DiningTableModel.find({ _id: { $in: [mergeRequest.sourceTableId, mergeRequest.targetTableId] }, restaurantId: request.auth!.restaurantId, active: true }).select("accountGroupId");
  if (tables.length !== 2) throw new HttpError(409, "TABLE_NOT_AVAILABLE", "Uma das mesas nÃ£o estÃ¡ disponÃ­vel.");
  const groupIds = new Set(tables.map((table) => table.accountGroupId?.toString() ?? table.id));
  if (groupIds.size > 1) {
    const groupId = [...groupIds][0];
    await DiningTableModel.updateMany({ _id: { $in: tables.map((table) => table._id) }, restaurantId: request.auth!.restaurantId }, { $set: { accountGroupId: new Types.ObjectId(groupId) } });
  }
  mergeRequest.status = "APPROVED";
  mergeRequest.resolvedAt = new Date();
  mergeRequest.resolvedById = new Types.ObjectId(request.auth!.id);
  await mergeRequest.save();
  response.json({ data: { status: mergeRequest.status } });
});

tablesRouter.get(
  "/accounts",
  requireRoles(...managementRoles, UserRole.SERVER, UserRole.KITCHEN),
  async (request, response) => {
    const restaurantId = new Types.ObjectId(request.auth!.restaurantId);
    const tables = await DiningTableModel.find({ restaurantId, active: true })
      .select("name accountClosedAt accountGroupId")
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
      .select("tableId publicNumber tableName status totalCents items createdAt")
      .sort({ createdAt: 1 });

    const groups = new Map<string, typeof tables>();
    for (const table of tables) {
      const groupId = table.accountGroupId?.toString() ?? table.id;
      const group = groups.get(groupId) ?? [];
      group.push(table);
      groups.set(groupId, group);
    }

    response.json({
      data: [...groups.entries()].map(([groupId, group]) => {
        const tableOrders = orders.filter((order) => {
          const member = group.find((table) => table.id === order.tableId.toString());
          if (!member) return false;
          const createdAt = order.get("createdAt");
          if (!(createdAt instanceof Date)) {
            throw new Error("Order creation timestamp is missing.");
          }
          return !member.accountClosedAt || createdAt > member.accountClosedAt;
        });
        const billableOrders = tableOrders.filter(
          (order) => order.status !== OrderStatus.CANCELLED,
        );
        return {
          groupId,
          tableId: group[0].id,
          tableIds: group.map((table) => table.id),
          tableNames: group.map((table) => table.name),
          tableName: group.map((table) => table.name).join(" + "),
          closedAt: group.every((table) => table.accountClosedAt)
            ? new Date(Math.max(...group.map((table) => table.accountClosedAt!.getTime()))).toISOString()
            : null,
          orders: tableOrders.map((order) => {
            const createdAt = order.get("createdAt");
            if (!(createdAt instanceof Date)) {
              throw new Error("Order creation timestamp is missing.");
            }
            return {
              id: order.id,
              publicNumber: order.publicNumber,
              tableName: group.find((table) => table.id === order.tableId.toString())?.name ?? group[0].name,
              status: order.status,
              totalCents: order.totalCents,
              createdAt: createdAt.toISOString(),
              items: order.items.map((item) => ({
                productName: item.productName,
                quantity: item.quantity,
                unitPriceCents: item.unitPriceCents,
                note: item.note ?? "",
              })),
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
  "/merge",
  requireRoles(...managementRoles, UserRole.SERVER, UserRole.KITCHEN),
  async (request, response) => {
    const { tableIds } = mergeTablesSchema.parse(request.body);
    const restaurantId = request.auth!.restaurantId;
    const tables = await DiningTableModel.find({
      _id: { $in: tableIds },
      restaurantId,
      active: true,
    }).select("name accountGroupId");
    if (tables.length !== tableIds.length) {
      throw new HttpError(404, "TABLE_NOT_FOUND", "Uma ou mais mesas não foram encontradas ou estão desativadas.");
    }

    const groupIds = new Set(tables.map((table) => table.accountGroupId?.toString() ?? table.id));
    if (groupIds.size > 1) {
      throw new HttpError(409, "TABLE_GROUP_CONFLICT", "As mesas selecionadas já pertencem a grupos diferentes.");
    }
    const groupId = [...groupIds][0];
    await DiningTableModel.updateMany(
      { _id: { $in: tableIds }, restaurantId },
      { $set: { accountGroupId: new Types.ObjectId(groupId) } },
    );

    response.json({
      data: {
        groupId,
        tableIds,
        tableNames: tables.map((table) => table.name),
        tableName: tables.map((table) => table.name).join(" + "),
      },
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
      "name accountClosedAt accountGroupId",
    );
    if (!table) {
      throw new HttpError(404, "NOT_FOUND", "Mesa não encontrada.");
    }

    const groupId = table.accountGroupId?.toString() ?? table.id;
    const members = await DiningTableModel.find({
      restaurantId,
      active: true,
      ...(table.accountGroupId
        ? { accountGroupId: table.accountGroupId }
        : { _id: table._id }),
    }).select("name accountClosedAt accountClosures");
    const accountStart = members.reduce((earliest, member) => {
      const start = member.accountClosedAt ?? new Date(0);
      return start < earliest ? start : earliest;
    }, new Date());
    const orders = await OrderModel.find({
      restaurantId,
      tableId: { $in: members.map((member) => member._id) },
      createdAt: { $gt: accountStart },
    }).select("tableId status totalCents createdAt");
    const currentOrders = orders.filter((order) => {
      const member = members.find((item) => item.id === order.tableId.toString());
      const createdAt = order.get("createdAt");
      return Boolean(member) && createdAt instanceof Date && (!member!.accountClosedAt || createdAt > member!.accountClosedAt);
    });
    const billableOrders = currentOrders.filter(
      (order) => order.status !== OrderStatus.CANCELLED,
    );
    const closedAt = new Date();
    await DiningTableModel.updateMany(
      { _id: { $in: members.map((member) => member._id) }, restaurantId },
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
    );

    response.json({
      data: {
        groupId,
        tableId: id,
        tableIds: members.map((member) => member.id),
        closedAt: closedAt.toISOString(),
        closedBy: request.auth!.name,
        orderCount: billableOrders.length,
        totalCents: billableOrders.reduce((total, order) => total + order.totalCents, 0),
        notice: "Fechamento manual registrado. Isso não comprova pagamento bancário.",
        closureCount: members.reduce((total, member) => total + member.accountClosures.length + 1, 0),
      },
    });
  },
);

tablesRouter.post(
  "/:id/unmerge",
  requireRoles(...managementRoles, UserRole.SERVER),
  async (request, response) => {
    const { id } = uuidParamSchema.parse(request.params);
    const table = await DiningTableModel.findOne({
      _id: id,
      restaurantId: request.auth!.restaurantId,
      active: true,
    }).select("accountGroupId");
    if (!table) throw new HttpError(404, "NOT_FOUND", "Mesa nÃ£o encontrada.");
    if (!table.accountGroupId) {
      throw new HttpError(409, "TABLE_NOT_GROUPED", "Esta mesa nÃ£o estÃ¡ agrupada com outra mesa.");
    }
    const members = await DiningTableModel.find({
      restaurantId: request.auth!.restaurantId,
      active: true,
      accountGroupId: table.accountGroupId,
    }).select("_id");
    await DiningTableModel.updateMany(
      { _id: { $in: members.map((member) => member._id) }, restaurantId: request.auth!.restaurantId },
      { $set: { accountGroupId: null } },
    );
    response.json({ data: { tableIds: members.map((member) => member.id) } });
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
