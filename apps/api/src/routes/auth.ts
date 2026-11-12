import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { Types } from "mongoose";
import { createSession, hashPassword, requireAuth, revokeSession, verifyPassword } from "../auth.js";
import { HttpError } from "../errors.js";
import { RestaurantModel, UserModel } from "../models.js";
import { loginSchema, registerSchema } from "../validation.js";

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: { code: "RATE_LIMITED", message: "Muitas tentativas. Tente novamente mais tarde." },
  },
});

authRouter.post("/register", authLimiter, async (request, response) => {
  const input = registerSchema.parse(request.body);
  const restaurant = await RestaurantModel.create({
    name: input.restaurantName,
    slug: input.slug,
    phone: input.phone,
  });

  try {
    const owner = await UserModel.create({
      restaurantId: restaurant._id,
      name: input.ownerName,
      email: input.email,
      passwordHash: await hashPassword(input.password),
      role: "OWNER",
    });

    const authenticatedUser = {
      id: owner.id,
      restaurantId: restaurant.id,
      name: owner.name,
      email: owner.email,
      role: owner.role,
    };
    await createSession(authenticatedUser, response);

    response.status(201).json({
      data: {
        user: authenticatedUser,
        restaurant: { id: restaurant.id, name: restaurant.name, slug: restaurant.slug },
      },
    });
  } catch (error) {
    await RestaurantModel.deleteOne({ _id: restaurant._id });
    throw error;
  }
});

authRouter.post("/login", authLimiter, async (request, response) => {
  const input = loginSchema.parse(request.body);
  const restaurant = await RestaurantModel.findOne({ slug: input.restaurantSlug }).select("_id name slug");
  if (!restaurant) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "E-mail, senha ou restaurante invalidos.");
  }

  const user = await UserModel.findOne({
    restaurantId: restaurant._id,
    email: input.email,
    active: true,
  }).select("+passwordHash");

  if (!user || !(await verifyPassword(input.password, user.passwordHash))) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "E-mail, senha ou restaurante invalidos.");
  }

  const authenticatedUser = {
    id: user.id,
    restaurantId: restaurant.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
  await createSession(authenticatedUser, response);

  response.status(200).json({
    data: {
      user: authenticatedUser,
      restaurant: { id: restaurant.id, name: restaurant.name, slug: restaurant.slug },
    },
  });
});

authRouter.post("/logout", async (request, response) => {
  await revokeSession(request, response);
  response.status(204).end();
});

authRouter.get("/me", requireAuth, async (request, response) => {
  const auth = request.auth!;
  if (!Types.ObjectId.isValid(auth.restaurantId)) {
    throw new HttpError(401, "INVALID_SESSION", "Sua sessao e invalida.");
  }
  const restaurant = await RestaurantModel.findById(auth.restaurantId).select("name slug");
  if (!restaurant) {
    throw new HttpError(401, "INVALID_SESSION", "Seu estabelecimento nao foi encontrado.");
  }
  response.json({
    data: {
      user: auth,
      restaurant: { id: restaurant.id, name: restaurant.name, slug: restaurant.slug },
    },
  });
});
