import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { config } from "../../config/index.js";
import { prisma } from "../../config/prisma.js";
import { ConflictError, UnauthorizedError } from "../../domain/errors/appError.js";
import { ERROR_CODES } from "../../domain/errors/errorCodes.js";
import { signAccessToken } from "./access-token.js";

const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  avatar: true,
  role: true,
  color: true,
  createdAt: true,
  updatedAt: true,
} as const;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

type PublicUser = Prisma.UserGetPayload<{ select: typeof publicUserSelect }>;
const refreshLifetimeMs = config.refreshTokenTtlDays * 86_400_000;
// Keep the bcrypt cost consistent when the email does not exist.
const dummyPasswordHash = "$2a$12$C6UzMDM.H6dfI/f/IKcEe.9tE1KdygIz84a/7gpyzGSaO1CBJAM2K";

function createRefreshCredential(userId: string) {
  const token = randomBytes(48).toString("base64url");
  return { token, data: { tokenHash: hashToken(token), userId, expiresAt: new Date(Date.now() + refreshLifetimeMs) } };
}

function session(user: PublicUser, refreshToken: string) {
  return { user, refreshToken, accessToken: signAccessToken(user.id) };
}

export async function login(email: string, password: string) {
  const result = await prisma.user.findUnique({ where: { email }, select: { ...publicUserSelect, password: true } });
  const valid = await bcrypt.compare(password, result?.password ?? dummyPasswordHash);
  if (!valid || !result) {
    throw new UnauthorizedError("Invalid email or password", ERROR_CODES.AUTH_INVALID_CREDENTIALS);
  }
  const { password: passwordHash, ...user } = result;
  void passwordHash;
  const refresh = createRefreshCredential(user.id);
  await prisma.refreshToken.create({ data: refresh.data });
  return session(user, refresh.token);
}

export async function register(name: string, email: string, password: string) {
  const initials = name.split(/\s+/).map((part) => part[0]).join("").toUpperCase().slice(0, 2);
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name, email, password: passwordHash, avatar: initials || "U", role: "Team Member", color: "#0052CC" },
        select: publicUserSelect,
      });
      const refresh = createRefreshCredential(user.id);
      await tx.refreshToken.create({ data: refresh.data });
      return session(user, refresh.token);
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" &&
        Array.isArray(error.meta?.target) && error.meta.target.includes("email")) {
      throw new ConflictError("User with this email already exists", ERROR_CODES.AUTH_EMAIL_ALREADY_EXISTS);
    }
    throw error;
  }
}

export async function rotate(rawToken: string) {
  const storedToken = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: { user: { select: publicUserSelect } },
  });
  if (!storedToken) {
    throw new UnauthorizedError("Refresh token is invalid", ERROR_CODES.AUTH_REFRESH_TOKEN_INVALID);
  }
  const now = new Date();
  if (storedToken.expiresAt <= now) {
    throw new UnauthorizedError("Refresh token has expired", ERROR_CODES.AUTH_REFRESH_TOKEN_EXPIRED);
  }
  if (storedToken.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { userId: storedToken.userId, revokedAt: null },
      data: { revokedAt: now },
    });
    throw new UnauthorizedError("Refresh token reuse detected", ERROR_CODES.AUTH_REFRESH_TOKEN_REUSED);
  }

  const next = createRefreshCredential(storedToken.userId);
  const rotated = await prisma.$transaction(async (tx) => {
    const claimed = await tx.refreshToken.updateMany({
      where: { id: storedToken.id, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { revokedAt: new Date() },
    });
    if (!claimed.count) return false;
    const replacement = await tx.refreshToken.create({ data: next.data });
    await tx.refreshToken.update({
      where: { id: storedToken.id },
      data: { replacedByTokenId: replacement.id },
    });
    return true;
  });
  if (!rotated) {
    return null;
  }
  return session(storedToken.user, next.token);
}

export async function logout(rawToken: string) {
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(rawToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
