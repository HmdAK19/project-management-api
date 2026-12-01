import type { Request, Response } from "express";
import { config } from "../../config/index.js";
import { UnauthorizedError } from "../../domain/errors/appError.js";
import { ERROR_CODES } from "../../domain/errors/errorCodes.js";
import * as auth from "./auth.service.js";

const REFRESH_COOKIE = "refreshToken";

const refreshCookieOptions = {
  httpOnly: true,
  secure: config.nodeEnv === "production",
  sameSite: config.nodeEnv === "production" ? "none" : "lax",
  path: "/api/auth",
} as const;

function readCookie(req: Request, name: string): string | undefined {
  const prefix = `${name}=`;
  const cookie = req.headers.cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));

  if (!cookie) return undefined;

  try {
    return decodeURIComponent(cookie.slice(prefix.length));
  } catch {
    return undefined;
  }
}

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE, token, {
    ...refreshCookieOptions,
    maxAge: config.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions);
}

function sendSession(res: Response, session: Awaited<ReturnType<typeof auth.login>>, message: string) {
  const { refreshToken, ...body } = session;
  setRefreshCookie(res, refreshToken);
  res.json({ success: true, message, ...body });
}

export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body;
  sendSession(res, await auth.login(email, password), "Login successful");
}

export async function register(req: Request, res: Response): Promise<void> {
  const { name, email, password } = req.body;
  const session = await auth.register(name, email, password);
  sendSession(res.status(201), session, "Registration successful");
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const rawToken = readCookie(req, REFRESH_COOKIE);
  if (!rawToken) {
    if (req.query.optional === "true") {
      res.status(204).send();
      return;
    }
    throw new UnauthorizedError("Refresh token is missing", ERROR_CODES.AUTH_REFRESH_TOKEN_MISSING);
  }
  let session;
  try {
    session = await auth.rotate(rawToken);
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      clearRefreshCookie(res);
    }
    throw error;
  }
  if (!session) {
    // A concurrent request may already have replaced the cookie.
    throw new UnauthorizedError("Refresh token is no longer active", ERROR_CODES.AUTH_REFRESH_TOKEN_INVALID);
  }
  sendSession(res, session, "Token refreshed");
}

export async function logout(req: Request, res: Response): Promise<void> {
  const rawToken = readCookie(req, REFRESH_COOKIE);
  if (rawToken) await auth.logout(rawToken);
  clearRefreshCookie(res);
  res.json({ success: true, message: "Logout successful" });
}
