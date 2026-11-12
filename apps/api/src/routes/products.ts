import { Router } from "express";
import { requireAuth, requireRoles, managementRoles } from "../auth.js";
import { CategoryModel, ProductModel } from "../models.js";
import { HttpError } from "../errors.js";
import { productSchema, uuidParamSchema } from "../validation.js";

export const productsRouter = Router();

productsRouter.use(requireAuth, requireRoles(...managementRoles));

productsRouter.get("/", async (request, response) => {
  const products = await ProductModel.find({
    restaurantId: request.auth!.restaurantId,
  })
    .populate({ path: "categoryId", select: "name active sortOrder" })
    .sort({ name: 1 });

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

  const product = await ProductModel.create({
    ...input,
    restaurantId: request.auth!.restaurantId,
  });
  response.status(201).json({ data: product });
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
  }

  const product = await ProductModel.findOneAndUpdate(
    { _id: id, restaurantId: request.auth!.restaurantId },
    { $set: input },
    { returnDocument: "after", runValidators: true },
  ).populate({ path: "categoryId", select: "name" });
  if (!product) {
    throw new HttpError(404, "NOT_FOUND", "Produto nao encontrado.");
  }

  const { categoryId, ...data } = product.toJSON();
  response.json({ data: { ...data, category: categoryId } });
});
