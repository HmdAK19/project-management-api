import type { NextFunction, Request, Response } from "express";

import { decodeAccessToken } from "../modules/auth/access-token.js";
import { prisma } from "../config/prisma.js";
import { UnauthorizedError } from "../domain/errors/appError.js";
import { ERROR_CODES } from "../domain/errors/errorCodes.js";

export const authenticate = async (
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const [scheme, token] = req.headers.authorization?.split(" ") ?? [];
    if (scheme !== "Bearer" || !token) throw new UnauthorizedError();

    const payload = decodeAccessToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true },
    });
    if (!user) {
      throw new UnauthorizedError(
        "User no longer exists",
        ERROR_CODES.AUTH_USER_NOT_FOUND,
      );
    }

    req.auth = { id: user.id };
    next();
  } catch (error) {
    next(error);
  }
};
