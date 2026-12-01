import type { Prisma } from '@prisma/client';
import { NotFoundError } from '../domain/errors/appError.js';

// Take the project row's write lock before reading related state on either provider.
export async function lockProject(tx: Pick<Prisma.TransactionClient, '$executeRaw'>, projectId: string): Promise<void> {
  const updated = await tx.$executeRaw`UPDATE "projects" SET "id" = "id" WHERE "id" = ${projectId}`;
  if (!updated) throw new NotFoundError('Project', projectId);
}
