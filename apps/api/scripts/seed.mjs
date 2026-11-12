import "dotenv/config";
import bcrypt from "bcryptjs";
import { connectDatabase, disconnectDatabase } from "../dist/database.js";
import {
  CategoryModel,
  DiningTableModel,
  ProductModel,
  RestaurantModel,
  UserModel,
} from "../dist/models.js";

const required = ["MONGODB_URI", "SEED_RESTAURANT_SLUG", "SEED_EMAIL", "SEED_PASSWORD"];
const missing = required.filter((key) => !process.env[key]);

if (missing.length > 0) {
  console.error(`Set these environment variables to seed development data: ${missing.join(", ")}`);
  process.exitCode = 1;
} else {
  try {
    await connectDatabase();
    const slug = process.env.SEED_RESTAURANT_SLUG.toLowerCase();
    const email = process.env.SEED_EMAIL.toLowerCase();
    const restaurant = await RestaurantModel.findOneAndUpdate(
      { slug },
      { $setOnInsert: { name: process.env.SEED_RESTAURANT_NAME ?? "Restaurante de demonstracao" } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    await UserModel.findOneAndUpdate(
      { restaurantId: restaurant._id, email },
      {
        $setOnInsert: {
          name: process.env.SEED_OWNER_NAME ?? "Proprietario de demonstracao",
          passwordHash: await bcrypt.hash(process.env.SEED_PASSWORD, 12),
          role: "OWNER",
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    const category = await CategoryModel.findOneAndUpdate(
      { restaurantId: restaurant._id, name: "Pratos" },
      { $setOnInsert: {} },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    await ProductModel.findOneAndUpdate(
      { restaurantId: restaurant._id, name: "Prato de demonstracao" },
      {
        $setOnInsert: {
          categoryId: category._id,
          description: "Item ficticio para desenvolvimento.",
          priceCents: 2500,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    await DiningTableModel.findOneAndUpdate(
      { restaurantId: restaurant._id, name: "Mesa 1" },
      { $setOnInsert: {} },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    console.log(`Development data ready for restaurant "${restaurant.slug}".`);
  } catch (error) {
    console.error("Failed to seed development data", error);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}
