import "dotenv/config";
import { connectDatabase, disconnectDatabase } from "../dist/database.js";

try {
  await connectDatabase();
  console.log("MongoDB connected; required indexes are ready.");
} catch (error) {
  console.error("Failed to connect to MongoDB", error);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
