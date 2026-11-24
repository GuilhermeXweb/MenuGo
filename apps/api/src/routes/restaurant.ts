import { Router } from "express";
import { requireAuth, requireRoles, managementRoles } from "../auth.js";
import { HttpError } from "../errors.js";
import { RestaurantModel } from "../models.js";
import { restaurantSettingsSchema } from "../validation.js";

export const restaurantRouter = Router();

restaurantRouter.use(requireAuth, requireRoles(...managementRoles));

restaurantRouter.get("/", async (request, response) => {
  const restaurant = await RestaurantModel.findById(request.auth!.restaurantId).select(
    "name slug description logoUrl phone email receivingOrders menuMessage estimatedPreparationMinutes",
  );
  if (!restaurant) {
    throw new HttpError(404, "NOT_FOUND", "Restaurante não encontrado.");
  }
  response.json({ data: restaurant });
});

restaurantRouter.patch("/", async (request, response) => {
  const input = restaurantSettingsSchema.partial().parse(request.body);
  if (Object.keys(input).length === 0) {
    throw new HttpError(400, "EMPTY_UPDATE", "Informe ao menos um campo para atualizar.");
  }

  const restaurant = await RestaurantModel.findByIdAndUpdate(
    request.auth!.restaurantId,
    { $set: input },
    { returnDocument: "after", runValidators: true },
  ).select("name slug description logoUrl phone email receivingOrders menuMessage estimatedPreparationMinutes");
  if (!restaurant) {
    throw new HttpError(404, "NOT_FOUND", "Restaurante não encontrado.");
  }
  response.json({ data: restaurant });
});
