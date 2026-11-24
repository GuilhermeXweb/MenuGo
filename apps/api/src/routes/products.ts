import { Router } from "express";
import { requireAuth, requireRoles, managementRoles } from "../auth.js";
import { CategoryModel, ProductModel } from "../models.js";
import { HttpError } from "../errors.js";
import {
  productSchema,
  reorderProductsSchema,
  uuidParamSchema,
} from "../validation.js";

export const productsRouter = Router();

productsRouter.use(requireAuth, requireRoles(...managementRoles));

productsRouter.get("/", async (request, response) => {
  const products = await ProductModel.find({
    restaurantId: request.auth!.restaurantId,
  })
    .populate({ path: "categoryId", select: "name active sortOrder" })
    .sort({ categoryId: 1, sortOrder: 1, name: 1 });

  response.json({
    data: products.map((product) => {
      const { categoryId, ...data } = product.toJSON();
      return { ...data, category: categoryId };
    }),
  });
});

productsRouter.post("/", async (request, response) => {
  const input = productSchema.parse(request.body);
  const category = await CategoryModel.findOne({
    _id: input.categoryId,
    restaurantId: request.auth!.restaurantId,
  }).select("_id");
  if (!category) {
    throw new HttpError(400, "INVALID_CATEGORY", "Selecione uma categoria deste restaurante.");
  }
  const lastProduct = await ProductModel.findOne({
    restaurantId: request.auth!.restaurantId,
    categoryId: input.categoryId,
  })
    .sort({ sortOrder: -1 })
    .select("sortOrder");

  const product = await ProductModel.create({
    ...input,
    sortOrder: input.sortOrder ?? (lastProduct?.sortOrder ?? -1) + 1,
    restaurantId: request.auth!.restaurantId,
  });
  response.status(201).json({ data: product });
});

productsRouter.patch("/order", async (request, response) => {
  const { categoryId, ids } = reorderProductsSchema.parse(request.body);
  const restaurantId = request.auth!.restaurantId;
  const products = await ProductModel.find({
    restaurantId,
    categoryId,
  }).select("_id");
  if (products.length !== ids.length) {
    throw new HttpError(400, "INVALID_PRODUCT_ORDER", "A ordem inclui produtos invalidos.");
  }
  const productIds = new Set(products.map((product) => product.id));
  if (ids.some((id) => !productIds.has(id))) {
    throw new HttpError(400, "INVALID_PRODUCT_ORDER", "A ordem inclui produtos invalidos.");
  }

  await ProductModel.bulkWrite(
    ids.map((id, sortOrder) => ({
      updateOne: {
        filter: { _id: id, restaurantId, categoryId },
        update: { $set: { sortOrder } },
      },
    })),
    { ordered: true },
  );
  const updated = await ProductModel.find({ restaurantId, categoryId })
    .populate({ path: "categoryId", select: "name active sortOrder" })
    .sort({ sortOrder: 1, name: 1 });
  response.json({ data: updated });
});

productsRouter.delete("/:id", async (request, response) => {
  const { id } = uuidParamSchema.parse(request.params);
  const result = await ProductModel.deleteOne({
    _id: id,
    restaurantId: request.auth!.restaurantId,
  });
  if (result.deletedCount === 0) {
    throw new HttpError(404, "NOT_FOUND", "Produto não encontrado.");
  }
  response.status(204).end();
});

productsRouter.patch("/:id", async (request, response) => {
  const { id } = uuidParamSchema.parse(request.params);
  const input = productSchema.partial().parse(request.body);
  if (Object.keys(input).length === 0) {
    throw new HttpError(400, "EMPTY_UPDATE", "Informe ao menos um campo para atualizar.");
  }
  if (input.categoryId) {
    const category = await CategoryModel.findOne({
      _id: input.categoryId,
      restaurantId: request.auth!.restaurantId,
    }).select("_id");
    if (!category) {
      throw new HttpError(400, "INVALID_CATEGORY", "Selecione uma categoria deste restaurante.");
    }
    const currentProduct = await ProductModel.findOne({
      _id: id,
      restaurantId: request.auth!.restaurantId,
    }).select("categoryId");
    if (!currentProduct) {
      throw new HttpError(404, "NOT_FOUND", "Produto não encontrado.");
    }
    if (
      input.categoryId !== currentProduct.categoryId.toString() &&
      input.sortOrder === undefined
    ) {
      const lastProduct = await ProductModel.findOne({
        restaurantId: request.auth!.restaurantId,
        categoryId: input.categoryId,
      })
        .sort({ sortOrder: -1 })
        .select("sortOrder");
      input.sortOrder = (lastProduct?.sortOrder ?? -1) + 1;
    }
  }

  const product = await ProductModel.findOneAndUpdate(
    { _id: id, restaurantId: request.auth!.restaurantId },
    { $set: input },
    { returnDocument: "after", runValidators: true },
  ).populate({ path: "categoryId", select: "name" });
  if (!product) {
    throw new HttpError(404, "NOT_FOUND", "Produto não encontrado.");
  }

  const { categoryId, ...data } = product.toJSON();
  response.json({ data: { ...data, category: categoryId } });
});
