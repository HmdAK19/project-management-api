import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { NotFoundError } from '../../domain/errors/appError.js';
import { lockProject } from '../../config/lockProject.js';

interface WikiInput {
  title?: string;
  content?: string;
  slug?: string;
  type?: string;
  status?: string;
}

function normalizeSlug(value: string): string {
  return value.normalize('NFKC').toLowerCase().trim()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '') || 'document';
}

async function uniqueSlug(tx: Prisma.TransactionClient, projectId: string, value: string, excludeId?: string) {
  const base = normalizeSlug(value);
  const candidates = await tx.wikiPage.findMany({
    where: { projectId, id: excludeId ? { not: excludeId } : undefined, OR: [
      { slug: base }, { slug: { startsWith: base + '-' } },
    ] },
    select: { slug: true },
  });
  const used = new Set(candidates.map(({ slug }) => slug));
  let slug = base;
  for (let suffix = 2; used.has(slug); suffix++) slug = `${base}-${suffix}`;
  return slug;
}

export function list(projectId: string, skip: number, take: number) {
  const where = { projectId };
  return prisma.$transaction([
    prisma.wikiPage.findMany({ where, orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], skip, take }),
    prisma.wikiPage.count({ where }),
  ]);
}

export async function get(projectId: string, id: string) {
  const page = await prisma.wikiPage.findUnique({ where: { id, projectId } });
  if (!page) throw new NotFoundError('WikiPage', id);
  return page;
}

export async function create(projectId: string, input: WikiInput & { title: string }) {
  return prisma.$transaction(async (tx) => {
    await lockProject(tx, projectId);
    const slug = await uniqueSlug(tx, projectId, input.slug || input.title);
    const { title, content, type, status } = input;
    return tx.wikiPage.create({ data: { projectId, title, content, slug, type, status } });
  });
}

export async function update(projectId: string, id: string, { title, content, slug, type, status }: WikiInput) {
  return prisma.$transaction(async (tx) => {
    await lockProject(tx, projectId);
    const existing = await tx.wikiPage.findUnique({ where: { id, projectId } });
    if (!existing) throw new NotFoundError('WikiPage', id);
    const nextSlug = slug || (title && title !== existing.title ? await uniqueSlug(tx, projectId, title, id) : undefined);
    return tx.wikiPage.update({ where: { id, projectId }, data: { title, content, slug: nextSlug, type, status } });
  });
}

export async function remove(projectId: string, id: string) {
  const result = await prisma.wikiPage.deleteMany({ where: { id, projectId } });
  if (!result.count) throw new NotFoundError('WikiPage', id);
}
