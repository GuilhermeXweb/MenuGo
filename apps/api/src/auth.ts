import "dotenv/config";
import bcrypt from "bcryptjs";
import type { NextFunction, Request, Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { Types } from "mongoose";
import { UserModel, UserRole, UserSessionModel, type UserRole as UserRoleType } from "./models.js";
import { HttpError } from "./errors.js";

const cookieName = "menugo_session";
const sessionDurationMs = 7 * 24 * 60 * 60 * 1000;

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must contain at least 32 characters.");
  }
  return secret;
}

const sessionSecret = getSessionSecret();

export interface AuthenticatedUser {
  id: string;
  restaurantId: string;
  name: string;
  email: string;
  role: UserRoleType;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedUser;
    }
  }
}

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export async function createSession(user: AuthenticatedUser, response: Response): Promise<void> {
  const sessionId = new Types.ObjectId();
  const expiresAt = new Date(Date.now() + sessionDurationMs);

  await UserSessionModel.create({
    _id: sessionId,
    userId: new Types.ObjectId(user.id),
    expiresAt,
  });

  const token = jwt.sign(
    { sid: sessionId.toHexString(), sub: user.id },
    sessionSecret,
    { expiresIn: "7d", issuer: "menugo-api", audience: "menugo-client" },
  );

  response.cookie(cookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function revokeSession(request: Request, response: Response): Promise<void> {
  const token = request.cookies?.[cookieName] as string | undefined;
  if (token) {
    try {
      const payload = jwt.verify(token, sessionSecret, {
        issuer: "menugo-api",
        audience: "menugo-client",
      }) as JwtPayload;
      if (typeof payload.sid === "string" && Types.ObjectId.isValid(payload.sid)) {
        await UserSessionModel.deleteOne({ _id: payload.sid });
      }
    } catch (error) {
      if (!(error instanceof jwt.JsonWebTokenError)) {
        throw error;
      }
    }
  }

  response.clearCookie(cookieName, { httpOnly: true, sameSite: "lax", path: "/" });
}

export async function requireAuth(
  request: Request,
  _response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = request.cookies?.[cookieName] as string | undefined;
    if (!token) {
      throw new HttpError(401, "UNAUTHENTICATED", "Entre na sua conta para continuar.");
    }

    let payload: JwtPayload;
    try {
      payload = jwt.verify(token, sessionSecret, {
        issuer: "menugo-api",
        audience: "menugo-client",
      }) as JwtPayload;
    } catch {
      throw new HttpError(401, "INVALID_SESSION", "Sua sessão expirou. Entre novamente.");
    }

    if (
      typeof payload.sid !== "string" ||
      typeof payload.sub !== "string" ||
      !Types.ObjectId.isValid(payload.sid) ||
      !Types.ObjectId.isValid(payload.sub)
    ) {
      throw new HttpError(401, "INVALID_SESSION", "Sua sessão é inválida.");
    }

    const session = await UserSessionModel.findOne({
      _id: payload.sid,
      userId: payload.sub,
      expiresAt: { $gt: new Date() },
    });
    if (!session) {
      throw new HttpError(401, "INVALID_SESSION", "Sua sessão expirou. Entre novamente.");
    }

    const user = await UserModel.findOne({
      _id: payload.sub,
      active: true,
    }).select("restaurantId name email role");
    if (!user || !user.restaurantId) {
      throw new HttpError(401, "INVALID_SESSION", "Sua sessão expirou. Entre novamente.");
    }

    request.auth = {
      id: user.id,
      restaurantId: user.restaurantId.toString(),
      name: user.name,
      email: user.email,
      role: user.role as UserRoleType,
    };
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRoles(...roles: UserRoleType[]) {
  return (request: Request, _response: Response, next: NextFunction): void => {
    if (!request.auth) {
      next(new HttpError(401, "UNAUTHENTICATED", "Entre na sua conta para continuar."));
      return;
    }
    if (!roles.includes(request.auth.role)) {
      next(new HttpError(403, "FORBIDDEN", "Você não tem permissão para esta operação."));
      return;
    }
    next();
  };
}

export const managementRoles = [UserRole.OWNER, UserRole.MANAGER] as const;
