import { Router } from "express";
import { requireAuth, requireRoles, managementRoles } from "../auth.js";
import { CategoryModel, ProductModel } from "../models.js";
import { HttpError } from "../errors.js";
import {
  categorySchema,
  reorderCategoriesSchema,
  uuidParamSchema,
} from "../validation.js";

export const categoriesRouter = Router();

categoriesRouter.use(requireAuth, requireRoles(...managementRoles));

categoriesRouter.get("/", async (request, response) => {
  const categories = await CategoryModel.find({
    restaurantId: request.auth!.restaurantId,
  }).sort({ sortOrder: 1, name: 1 });
  response.json({ data: categories });
});

categoriesRouter.post("/", async (request, response) => {
  const input = categorySchema.parse(request.body);
  const lastCategory = await CategoryModel.findOne({
    restaurantId: request.auth!.restaurantId,
  })
    .sort({ sortOrder: -1 })
    .select("sortOrder");
  const category = await CategoryModel.create({
    ...input,
    sortOrder: input.sortOrder ?? (lastCategory?.sortOrder ?? -1) + 1,
    restaurantId: request.auth!.restaurantId,
  });
  response.status(201).json({ data: category });
});

categoriesRouter.patch("/order", async (request, response) => {
  const { ids } = reorderCategoriesSchema.parse(request.body);
  const restaurantId = request.auth!.restaurantId;
  const categories = await CategoryModel.find({
    restaurantId,
  }).select("_id");
  if (categories.length !== ids.length) {
    throw new HttpError(400, "INVALID_CATEGORY_ORDER", "A ordem inclui categorias invalidas.");
  }
  const categoryIds = new Set(categories.map((category) => category.id));
  if (ids.some((id) => !categoryIds.has(id))) {
    throw new HttpError(400, "INVALID_CATEGORY_ORDER", "A ordem inclui categorias invalidas.");
  }

  await CategoryModel.bulkWrite(
    ids.map((id, sortOrder) => ({
      updateOne: {
        filter: { _id: id, restaurantId },
        update: { $set: { sortOrder } },
      },
    })),
    { ordered: true },
  );
  const updated = await CategoryModel.find({ restaurantId }).sort({ sortOrder: 1, name: 1 });
  response.json({ data: updated });
});

categoriesRouter.delete("/:id", async (request, response) => {
  const { id } = uuidParamSchema.parse(request.params);
  const restaurantId = request.auth!.restaurantId;
  const category = await CategoryModel.findOne({ _id: id, restaurantId }).select("_id");
  if (!category) {
    throw new HttpError(404, "NOT_FOUND", "Categoria não encontrada.");
  }

  const hasProducts = await ProductModel.exists({ restaurantId, categoryId: id });
  if (hasProducts) {
    throw new HttpError(
      409,
      "CATEGORY_NOT_EMPTY",
      "Mova ou remova os produtos vinculados antes de apagar esta categoria.",
    );
  }

  await CategoryModel.deleteOne({ _id: id, restaurantId });
  response.status(204).end();
});

categoriesRouter.patch("/:id", async (request, response) => {
  const { id } = uuidParamSchema.parse(request.params);
  const input = categorySchema.partial().parse(request.body);
  if (Object.keys(input).length === 0) {
    throw new HttpError(400, "EMPTY_UPDATE", "Informe ao menos um campo para atualizar.");
  }

  const category = await CategoryModel.findOneAndUpdate(
    { _id: id, restaurantId: request.auth!.restaurantId },
    { $set: input },
    { returnDocument: "after", runValidators: true },
  );
  if (!category) {
    throw new HttpError(404, "NOT_FOUND", "Categoria não encontrada.");
  }
  response.json({ data: category });
});
