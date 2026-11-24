import "dotenv/config";
import { app } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./database.js";

const port = Number(process.env.PORT ?? 3000);
const host =
  process.env.HOST ??
  (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");

async function start(): Promise<void> {
  await connectDatabase();
  const server = app.listen(port, host, () => {
    console.log(`MenuGo API listening at http://${host}:${port}`);
  });

  const shutdown = (signal: string) => {
    console.log(`${signal} received; closing MenuGo API`);
    server.close(() => {
      void disconnectDatabase().then(() => process.exit(0));
    });
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

start().catch(async (error: unknown) => {
  console.error("Failed to start MenuGo API", error);
  await disconnectDatabase();
  process.exitCode = 1;
});
