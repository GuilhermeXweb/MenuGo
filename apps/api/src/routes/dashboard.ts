import { Router } from "express";
import { Types } from "mongoose";
import { requireAuth, requireRoles, managementRoles } from "../auth.js";
import { OrderModel, OrderStatus } from "../models.js";
import { dashboardQuerySchema, ordersExportQuerySchema } from "../validation.js";

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth, requireRoles(...managementRoles));

dashboardRouter.get("/orders.csv", async (request, response) => {
  const { date: requestedDate, status } = ordersExportQuerySchema.parse(request.query);
  const date = requestedDate ?? new Date().toISOString().slice(0, 10);
  const start = new Date(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== date) {
    dashboardQuerySchema.parse({ date: "invalid" });
  }
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  const filter = {
    restaurantId: new Types.ObjectId(request.auth!.restaurantId),
    createdAt: { $gte: start, $lt: end },
    ...(status ? { status } : {}),
  };
  const orders = await OrderModel.find(filter)
    .select("publicNumber tableName status totalCents createdAt")
    .sort({ createdAt: 1 });
  const csvCell = (value: string | number) => {
    const text = String(value);
    const safeText = typeof value === "string" && /^[\s]*[=+\-@]/.test(text)
      ? `'${text}`
      : text;
    return `"${safeText.replace(/"/g, '""')}"`;
  };
  const rows = [
    ["Pedido", "Mesa", "Status", "Total (centavos)", "Criado em"],
    ...orders.map((order) => {
      const createdAt = order.get("createdAt");
      if (!(createdAt instanceof Date)) {
        throw new Error("Order creation timestamp is missing.");
      }
      return [
        order.publicNumber,
        order.tableName,
        order.status,
        order.totalCents,
        createdAt.toISOString(),
      ];
    }),
  ];
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  response
    .status(200)
    .setHeader("Content-Disposition", `attachment; filename="pedidos-${date}.csv"`)
    .type("text/csv; charset=utf-8")
    .send(`\uFEFF${csv}`);
});

dashboardRouter.get("/", async (request, response) => {
  const { date: requestedDate } = dashboardQuerySchema.parse(request.query);
  const date = requestedDate ?? new Date().toISOString().slice(0, 10);
  const start = new Date(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== date) {
    dashboardQuerySchema.parse({ date: "invalid" });
  }
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  const filter = {
    restaurantId: new Types.ObjectId(request.auth!.restaurantId),
    createdAt: { $gte: start, $lt: end },
  };

  const [summary, recentOrders] = await Promise.all([
    OrderModel.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          ordersToday: { $sum: 1 },
          ordersInProgress: {
            $sum: {
              $cond: [
                { $in: ["$status", [OrderStatus.RECEIVED, OrderStatus.PREPARING]] },
                1,
                0,
              ],
            },
          },
          ordersReady: {
            $sum: { $cond: [{ $eq: ["$status", OrderStatus.READY] }, 1, 0] },
          },
          orderValueCents: {
            $sum: {
              $cond: [
                { $ne: ["$status", OrderStatus.CANCELLED] },
                "$totalCents",
                0,
              ],
            },
          },
        },
      },
    ]),
    OrderModel.aggregate<{
      _id: Types.ObjectId;
      publicNumber: number;
      tableName: string;
      status: string;
      totalCents: number;
      createdAt: Date;
    }>([
      { $match: filter },
      { $sort: { createdAt: -1 } },
      { $limit: 6 },
      {
        $project: {
          publicNumber: 1,
          tableName: 1,
          status: 1,
          totalCents: 1,
          createdAt: 1,
        },
      },
    ]),
  ]);
  const metrics = summary[0];

  response.json({
    data: {
      date,
      metrics: {
        ordersToday: metrics?.ordersToday ?? 0,
        ordersInProgress: metrics?.ordersInProgress ?? 0,
        ordersReady: metrics?.ordersReady ?? 0,
        orderValueCents: metrics?.orderValueCents ?? 0,
      },
      recentOrders: recentOrders.map((order) => ({
        id: order._id.toString(),
        publicNumber: order.publicNumber,
        tableName: order.tableName,
        status: order.status,
        totalCents: order.totalCents,
        createdAt: order.createdAt.toISOString(),
      })),
    },
  });
});
