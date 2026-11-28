import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import { authRouter } from "./routes/auth.js";
import { categoriesRouter } from "./routes/categories.js";
import { ordersRouter } from "./routes/orders.js";
import { productsRouter } from "./routes/products.js";
import { tablesRouter } from "./routes/tables.js";
import { restaurantRouter } from "./routes/restaurant.js";
import { dashboardRouter } from "./routes/dashboard.js";
import { kitchenRouter } from "./routes/kitchen.js";
import { publicMenuRouter } from "./routes/public-menu.js";
import { errorHandler, HttpError } from "./errors.js";
import { isDatabaseReady } from "./database.js";

export const app = express();

app.disable("x-powered-by");
// A aplicação roda atrás do proxy da Vercel. Isso permite que o
// express-rate-limit leia corretamente o IP encaminhado no X-Forwarded-For.
app.set("trust proxy", 1);
app.use((request, response, next) => {
  const encodedBody = request.headers["x-menugo-json-body"];
  if (typeof encodedBody === "string") {
    const jsonBody = Buffer.from(encodedBody, "base64").toString("utf8").trim();
    if (jsonBody.length === 0) {
      next();
      return;
    }
    try {
      request.body = JSON.parse(jsonBody);
      next();
    } catch {
      response.status(400).json({
        error: { code: "INVALID_JSON", message: "O corpo da requisição não contém JSON válido." },
      });
    }
    return;
  }

  if (!Buffer.isBuffer(request.body) || request.body.length === 0) {
    next();
    return;
  }

  try {
    request.body = JSON.parse(request.body.toString("utf8"));
    next();
  } catch {
    response.status(400).json({
      error: { code: "INVALID_JSON", message: "O corpo da requisição não contém JSON válido." },
    });
  }
});
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        imgSrc: ["'self'", "data:", "https:"],
      },
    },
    hsts:
      process.env.NODE_ENV === "production"
        ? { maxAge: 31_536_000, includeSubDomains: true }
        : false,
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.get("/health", (_request, response) => {
  response.status(200).json({ status: "ok", service: "menugo-api" });
});

app.get("/ready", async (_request, response) => {
  if (!isDatabaseReady()) {
    response.status(503).json({
      error: { code: "DATABASE_UNAVAILABLE", message: "Banco de dados indisponível." },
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
app.use("/api/kitchen", kitchenRouter);
app.use("/api/public/menu", publicMenuRouter);
app.use("/api/public/orders", ordersRouter);

app.use((_request, _response, next) => {
  next(new HttpError(404, "ROUTE_NOT_FOUND", "Rota não encontrada."));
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
        error: { code: "INVALID_JSON", message: "O corpo da requisição não contém JSON válido." },
      });
      return;
    }
    next(error);
  },
);

app.use(errorHandler);
