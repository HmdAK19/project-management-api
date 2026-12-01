import { createHmac, timingSafeEqual } from "node:crypto";
import { config } from "../../config/index.js";
import { UnauthorizedError } from "../../domain/errors/appError.js";
import { ERROR_CODES } from "../../domain/errors/errorCodes.js";

function base64Url(value: string): string {
  return Buffer.from(value).toString("base64url");
}

export function signAccessToken(userId: string): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64Url(
    JSON.stringify({
      sub: userId,
      iat: now,
      exp: now + config.accessTokenTtlSeconds,
    }),
  );
  const signature = createHmac("sha256", config.jwtSecret)
    .update(`${header}.${payload}`)
    .digest("base64url");

  return `${header}.${payload}.${signature}`;
}

interface AccessTokenPayload {
  sub: string;
  exp: number;
}

export const decodeAccessToken = (token: string): AccessTokenPayload => {
  const segments = token.split(".");
  const [header, payload, signature] = segments;
  if (segments.length !== 3 || !header || !payload || !signature) {
    throw new UnauthorizedError(
      "Access token is invalid",
      ERROR_CODES.AUTH_ACCESS_TOKEN_INVALID,
    );
  }

  const expected = createHmac("sha256", config.jwtSecret)
    .update(`${header}.${payload}`)
    .digest();
  const received = Buffer.from(signature, "base64url");
  if (
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  ) {
    throw new UnauthorizedError(
      "Access token is invalid",
      ERROR_CODES.AUTH_ACCESS_TOKEN_INVALID,
    );
  }

  let decoded: AccessTokenPayload;
  try {
    decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as AccessTokenPayload;
  } catch {
    throw new UnauthorizedError(
      "Access token is invalid",
      ERROR_CODES.AUTH_ACCESS_TOKEN_INVALID,
    );
  }

  if (!decoded || typeof decoded.sub !== "string" || !decoded.sub || !Number.isSafeInteger(decoded.exp)) {
    throw new UnauthorizedError("Access token is invalid", ERROR_CODES.AUTH_ACCESS_TOKEN_INVALID);
  }
  if (decoded.exp <= Math.floor(Date.now() / 1000)) {
    throw new UnauthorizedError(
      "Access token has expired",
      ERROR_CODES.AUTH_ACCESS_TOKEN_EXPIRED,
    );
  }
  return decoded;
};
