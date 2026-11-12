import { Router } from "express";
import { requireAuth, requireRoles, managementRoles } from "../auth.js";
import { DiningTableModel } from "../models.js";
import { HttpError } from "../errors.js";
import { tableSchema, uuidParamSchema } from "../validation.js";

export const tablesRouter = Router();

tablesRouter.use(requireAuth, requireRoles(...managementRoles));

tablesRouter.get("/", async (request, response) => {
  const tables = await DiningTableModel.find({
    restaurantId: request.auth!.restaurantId,
  }).sort({ name: 1 });
  response.json({ data: tables });
});

tablesRouter.post("/", async (request, response) => {
  const input = tableSchema.parse(request.body);
  const table = await DiningTableModel.create({
    ...input,
    restaurantId: request.auth!.restaurantId,
  });
  response.status(201).json({ data: table });
});

tablesRouter.patch("/:id", async (request, response) => {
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
    throw new HttpError(404, "NOT_FOUND", "Mesa nao encontrada.");
  }
  response.json({ data: table });
});
