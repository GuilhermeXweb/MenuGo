import cookieParser from "cookie-parser";
import express from "express";
import { authRouter } from "./routes/auth.js";
import { categoriesRouter } from "./routes/categories.js";
import { ordersRouter } from "./routes/orders.js";
import { productsRouter } from "./routes/products.js";
import { tablesRouter } from "./routes/tables.js";
import { restaurantRouter } from "./routes/restaurant.js";
import { dashboardRouter } from "./routes/dashboard.js";
import { publicMenuRouter } from "./routes/public-menu.js";
import { errorHandler, HttpError } from "./errors.js";
import { isDatabaseReady } from "./database.js";

export const app = express();

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.get("/health", (_request, response) => {
  response.status(200).json({ status: "ok", service: "menugo-api" });
});

app.get("/ready", async (_request, response) => {
  if (!isDatabaseReady()) {
    response.status(503).json({
      error: { code: "DATABASE_UNAVAILABLE", message: "Banco de dados indisponivel." },
    });
    return;
  }
  response.status(200).json({ status: "ready", service: "menugo-api" });
});

app.use("/api/auth", authRouter);
app.use("/api/categories", categoriesRouter);
app.use("/api/products", productsRouter);
app.use("/api/tables", tablesRouter);
app.use("/api/restaurant", restaurantRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/public/menu", publicMenuRouter);
app.use("/api/public/orders", ordersRouter);

app.use((_request, _response, next) => {
  next(new HttpError(404, "ROUTE_NOT_FOUND", "Rota nao encontrada."));
});

app.use(
  (
    error: unknown,
    _request: express.Request,
    response: express.Response,
    next: express.NextFunction,
  ) => {
    if (
      typeof error === "object" &&
      error !== null &&
      "type" in error &&
      error.type === "entity.parse.failed"
    ) {
      response.status(400).json({
        error: { code: "INVALID_JSON", message: "O corpo da requisicao nao contem JSON valido." },
      });
      return;
    }
    next(error);
  },
);

app.use(errorHandler);
