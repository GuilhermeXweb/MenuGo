import mongoose from "mongoose";
import {
  CategoryModel,
  DiningTableModel,
  OrderModel,
  OrderSequenceModel,
  ProductModel,
  RestaurantModel,
  UserModel,
  UserSessionModel,
} from "./models.js";

export async function connectDatabase(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI must be configured before starting the API.");
  }

  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  }
  await Promise.all(
    [
      RestaurantModel,
      UserModel,
      UserSessionModel,
      CategoryModel,
      ProductModel,
      DiningTableModel,
      OrderModel,
      OrderSequenceModel,
    ].map((model) => model.init()),
  );
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}

export function isDatabaseReady(): boolean {
  return mongoose.connection.readyState === 1;
}

export { mongoose };
