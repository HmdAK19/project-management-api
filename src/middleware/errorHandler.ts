import { Prisma } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { ERROR_CODES } from "../domain/errors/errorCodes.js";
import type { ErrorPayload } from "../domain/errors/types.js";
import { AppError, ConflictError } from "../domain/errors/appError.js";

const toErrorPayload = (error: unknown): ErrorPayload => {
  if (error instanceof AppError) {
    return {
      code: error.code,
      message: error.message,
      ...(error.params && { params: error.params }),
      ...(error.fields?.length && { fields: error.fields }),
      ...(error.details !== undefined && { details: error.details }),
    };
  }

  return {
    code: ERROR_CODES.INTERNAL_SERVER_ERROR,
    message: "Internal Server Error",
  };
};

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (res.headersSent) {
    _next(error);
    return;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError &&
      ["P2002", "P2003", "P2025", "P2034"].includes(error.code)) {
    error = new ConflictError("The operation conflicts with the current data");
  }

  const parserError = typeof error === "object" && error !== null && "type" in error
    ? error.type
    : undefined;
  const clientError = parserError === "entity.too.large" || parserError === "parameters.too.many"
    ? { status: 413, message: "Request body exceeds the allowed limits" }
    : parserError === "encoding.unsupported" || parserError === "charset.unsupported"
      ? { status: 415, message: "Unsupported request body encoding" }
      : parserError === "entity.parse.failed" || parserError === "request.size.invalid"
        ? { status: 400, message: "Malformed request body" }
        : error instanceof URIError && "status" in error && error.status === 400
          ? { status: 400, message: "Malformed route parameter" }
          : undefined;
  const statusCode = error instanceof AppError ? error.statusCode : clientError?.status ?? 500;
  const payload = clientError
    ? { code: ERROR_CODES.VALIDATION_FAILED, message: clientError.message }
    : toErrorPayload(error);
  const timestamp = new Date().toISOString();

  if (statusCode >= 500) {
    console.error(`[${timestamp}] [${String(res.locals.requestId)}] ERROR:`, error);
  } else if (statusCode !== 401) {
    console.warn(`[${timestamp}] [${String(res.locals.requestId)}] ${statusCode}: ${payload.message}`);
  }

  res.status(statusCode).json({
    success: false,
    error: payload,
  });
}
