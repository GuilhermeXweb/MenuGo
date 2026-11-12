import { Router } from "express";
import { requireAuth, requireRoles, managementRoles } from "../auth.js";
import { CategoryModel } from "../models.js";
import { HttpError } from "../errors.js";
import { categorySchema, uuidParamSchema } from "../validation.js";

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
  const category = await CategoryModel.create({
    ...input,
    restaurantId: request.auth!.restaurantId,
  });
  response.status(201).json({ data: category });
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
    throw new HttpError(404, "NOT_FOUND", "Categoria nao encontrada.");
  }
  response.json({ data: category });
});
