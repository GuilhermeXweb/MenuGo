import type { ErrorRequestHandler } from "express";
import mongoose from "mongoose";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof HttpError) {
    response.status(error.status).json({
      error: { code: error.code, message: error.message },
    });
    return;
  }

  if (error instanceof ZodError) {
    response.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Os dados enviados sao invalidos.",
        details: error.issues.map(({ path, message }) => ({
          field: path.join("."),
          message,
        })),
      },
    });
    return;
  }

  if (error instanceof mongoose.Error.CastError) {
    response.status(400).json({
      error: { code: "INVALID_ID", message: "Identificador invalido." },
    });
    return;
  }

  if (error instanceof mongoose.Error.ValidationError) {
    response.status(400).json({
      error: { code: "VALIDATION_ERROR", message: "Os dados enviados sao invalidos." },
    });
    return;
  }

  if (error instanceof mongoose.mongo.MongoServerError) {
    if (error.code === 11000) {
      response.status(409).json({
        error: { code: "CONFLICT", message: "Ja existe um registro com esses dados." },
      });
      return;
    }
  }

  if (error instanceof mongoose.Error.MongooseServerSelectionError) {
    response.status(503).json({
      error: { code: "DATABASE_UNAVAILABLE", message: "Banco de dados indisponivel." },
    });
    return;
  }

  console.error("Unhandled API error", error);
  response.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "Ocorreu um erro interno." },
  });
};
