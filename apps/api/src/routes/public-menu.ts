import { Router } from "express";
import { HttpError } from "../errors.js";
import { CategoryModel, DiningTableModel, ProductModel, RestaurantModel, TableMergeRequestModel } from "../models.js";
import { publicMenuParamsSchema, tableMergeRequestSchema } from "../validation.js";

export const publicMenuRouter = Router();

publicMenuRouter.get("/:slug/:tableId", async (request, response) => {
  const { slug, tableId } = publicMenuParamsSchema.parse(request.params);
  const restaurant = await RestaurantModel.findOne({ slug }).select(
    "name slug description logoUrl receivingOrders menuMessage estimatedPreparationMinutes",
  );
  if (!restaurant) {
    throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurante não encontrado.");
  }

  const table = await DiningTableModel.findOne({
    _id: tableId,
    restaurantId: restaurant._id,
    active: true,
  }).select("name");
  if (!table) {
    throw new HttpError(404, "INVALID_TABLE", "Esta mesa não existe ou está desativada.");
  }
  const otherTables = await DiningTableModel.find({
    restaurantId: restaurant._id,
    active: true,
    _id: { $ne: table._id },
  }).select("name").sort({ name: 1 });

  const categories = await CategoryModel.find({
    restaurantId: restaurant._id,
    active: true,
  }).sort({ sortOrder: 1, name: 1 });
  const products = categories.length
    ? await ProductModel.find({
        restaurantId: restaurant._id,
        categoryId: { $in: categories.map((category) => category._id) },
        active: true,
        available: true,
      }).sort({ sortOrder: 1, name: 1 })
    : [];

  response.json({
    data: {
      restaurant: {
        name: restaurant.name,
        slug: restaurant.slug,
        description: restaurant.description ?? "",
        logoUrl: restaurant.logoUrl ?? "",
        receivingOrders: restaurant.receivingOrders,
        menuMessage: restaurant.menuMessage ?? "",
        estimatedPreparationMinutes: restaurant.estimatedPreparationMinutes ?? null,
      },
      table: { id: table.id, name: table.name },
      otherTables: otherTables.map((otherTable) => ({ id: otherTable.id, name: otherTable.name })),
      categories: categories.map((category) => ({
        id: category.id,
        name: category.name,
        products: products
          .filter((product) => product.categoryId.toString() === category.id)
          .map((product) => ({
            id: product.id,
            name: product.name,
            description: product.description ?? "",
            imageUrl: product.imageUrl ?? "",
            priceCents: product.priceCents,
          })),
      })),
    },
  });
});

publicMenuRouter.post("/:slug/:tableId/merge-request", async (request, response) => {
  const { slug, tableId } = publicMenuParamsSchema.parse(request.params);
  const { targetTableId } = tableMergeRequestSchema.parse(request.body);
  const restaurant = await RestaurantModel.findOne({ slug }).select("_id");
  if (!restaurant) throw new HttpError(404, "RESTAURANT_NOT_FOUND", "Restaurante nÃ£o encontrado.");
  const tables = await DiningTableModel.find({
    restaurantId: restaurant._id,
    active: true,
    _id: { $in: [tableId, targetTableId] },
  }).select("name accountGroupId");
  if (tables.length !== 2) throw new HttpError(404, "INVALID_TABLE", "Uma das mesas nÃ£o estÃ¡ disponÃ­vel.");
  const source = tables.find((item) => item.id === tableId)!;
  const target = tables.find((item) => item.id === targetTableId)!;
  const sourceGroup = source.accountGroupId?.toString() ?? source.id;
  const targetGroup = target.accountGroupId?.toString() ?? target.id;
  if (sourceGroup === targetGroup) {
    throw new HttpError(409, "TABLES_ALREADY_JOINED", "Essas mesas jÃ¡ estÃ£o na mesma comanda.");
  }
  const existing = await TableMergeRequestModel.findOne({
    restaurantId: restaurant._id,
    status: "PENDING",
    $or: [
      { sourceTableId: source._id, targetTableId: target._id },
      { sourceTableId: target._id, targetTableId: source._id },
    ],
  });
  if (existing) {
    response.json({ data: { id: existing.id, status: existing.status } });
    return;
  }
  const mergeRequest = await TableMergeRequestModel.create({
    restaurantId: restaurant._id,
    sourceTableId: source._id,
    targetTableId: target._id,
    sourceTableName: source.name,
    targetTableName: target.name,
  });
  response.status(201).json({ data: { id: mergeRequest.id, status: mergeRequest.status } });
});
