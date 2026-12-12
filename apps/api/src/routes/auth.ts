import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import mongoose, { Types } from "mongoose";
import { createSession, hashPassword, requireAuth, revokeSession, verifyPassword } from "../auth.js";
import { HttpError } from "../errors.js";
import { RestaurantModel, UserModel } from "../models.js";
import { loginSchema, registerSchema } from "../validation.js";

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  keyGenerator: (request) => {
    const ip = request.ip ?? request.socket.remoteAddress;
    if (!ip) throw new Error("Unable to determine client IP for rate limiting.");
    return ipKeyGenerator(ip, 56);
  },
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: { code: "RATE_LIMITED", message: "Muitas tentativas. Tente novamente mais tarde." },
  },
});

function slugifyRestaurantName(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");

  return slug.length >= 3 ? slug : "restaurante";
}

async function createRestaurant(name: string, phone?: string) {
  const baseSlug = slugifyRestaurantName(name);
  let suffix = 1;

  while (true) {
    const suffixText = suffix === 1 ? "" : `-${suffix}`;
    const baseLength = 48 - suffixText.length;
    const slug = `${baseSlug.slice(0, baseLength).replace(/-+$/g, "")}${suffixText}`;

    try {
      return await RestaurantModel.create({ name, slug, phone });
    } catch (error) {
      if (
        error instanceof mongoose.mongo.MongoServerError &&
        error.code === 11000 &&
        error.keyPattern?.slug
      ) {
        suffix += 1;
        continue;
      }
      throw error;
    }
  }
}

authRouter.post("/register", authLimiter, async (request, response) => {
  const input = registerSchema.parse(request.body);
  if (await UserModel.exists({ email: input.email })) {
    throw new HttpError(409, "EMAIL_ALREADY_REGISTERED", "Este e-mail já está cadastrado. Faça login ou utilize outro e-mail.");
  }

  const restaurant = await createRestaurant(input.restaurantName, input.phone);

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
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) {
      throw new HttpError(409, "EMAIL_ALREADY_REGISTERED", "Este e-mail já está cadastrado. Faça login ou utilize outro e-mail.");
    }
    throw error;
  }
});

authRouter.post("/login", authLimiter, async (request, response) => {
  const input = loginSchema.parse(request.body);
  const users = await UserModel.find({
    email: input.email,
    active: true,
  }).limit(2).select("+passwordHash");

  if (users.length !== 1 || !(await verifyPassword(input.password, users[0].passwordHash))) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "E-mail ou senha inválidos.");
  }

  const user = users[0];
  const restaurant = await RestaurantModel.findById(user.restaurantId).select("_id name slug");
  if (!restaurant) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "E-mail ou senha inválidos.");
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
    throw new HttpError(401, "INVALID_SESSION", "Sua sessão é inválida.");
  }
  const restaurant = await RestaurantModel.findById(auth.restaurantId).select("name slug");
  if (!restaurant) {
    throw new HttpError(401, "INVALID_SESSION", "Seu estabelecimento não foi encontrado.");
  }
  response.json({
    data: {
      user: auth,
      restaurant: { id: restaurant.id, name: restaurant.name, slug: restaurant.slug },
    },
  });
});
