import { prisma, type DatabaseClient } from '../../config/prisma.js';
import { NotFoundError, ValidationError } from '../../domain/errors/appError.js';
import { lockProject } from '../../config/lockProject.js';

type Transaction = Parameters<Parameters<DatabaseClient['$transaction']>[0]>[0];

interface BoardScope {
  projectId: string;
  boardId: string;
}

async function verifyBoard(db: Pick<Transaction, 'board'> | Pick<DatabaseClient, 'board'>, { projectId, boardId }: BoardScope) {
  const board = await db.board.findUnique({ where: { id: boardId, projectId }, select: { id: true } });
  if (!board) throw new NotFoundError('Board', boardId);
}

async function write<T>(scope: BoardScope, operation: (tx: Transaction) => Promise<T>) {
  return prisma.$transaction(async (tx) => {
    await lockProject(tx, scope.projectId);
    await verifyBoard(tx, scope);
    return operation(tx);
  });
}

export async function list(scope: BoardScope) {
  await verifyBoard(prisma, scope);
  return prisma.boardColumn.findMany({
    where: { boardId: scope.boardId },
    include: { tasks: { where: { projectId: scope.projectId }, orderBy: [{ order: 'asc' }, { id: 'asc' }] } },
    orderBy: [{ order: 'asc' }, { id: 'asc' }],
  });
}

export async function create(scope: BoardScope, title: string) {
  return write(scope, async (tx) => {
    const { _max } = await tx.boardColumn.aggregate({ where: { boardId: scope.boardId }, _max: { order: true } });
    return tx.boardColumn.create({
      data: { boardId: scope.boardId, name: title, status: 'TODO', order: (_max.order ?? -1) + 1 },
    });
  });
}

async function findColumn(tx: Transaction, boardId: string, columnId: string) {
  const column = await tx.boardColumn.findUnique({
    where: { id: columnId, boardId },
    include: { _count: { select: { tasks: true } } },
  });
  if (!column) throw new NotFoundError('Column', columnId);
  return column;
}

export async function update(scope: BoardScope, columnId: string, title: string) {
  return write(scope, async (tx) => {
    await findColumn(tx, scope.boardId, columnId);
    return tx.boardColumn.update({ where: { id: columnId, boardId: scope.boardId }, data: { name: title } });
  });
}

function getOrderedColumns(tx: Transaction, boardId: string) {
  return tx.boardColumn.findMany({ where: { boardId }, orderBy: [{ order: 'asc' }, { id: 'asc' }] });
}

function saveOrder(tx: Transaction, columns: Awaited<ReturnType<typeof getOrderedColumns>>) {
  return Promise.all(columns.map((column, order) =>
    column.order === order ? column : tx.boardColumn.update({ where: { id: column.id }, data: { order } }),
  ));
}

export async function remove(scope: BoardScope, columnId: string) {
  await write(scope, async (tx) => {
    const column = await findColumn(tx, scope.boardId, columnId);
    if (column._count.tasks) throw new ValidationError('Move tasks out of a column before removing it');
    await tx.boardColumn.delete({ where: { id: columnId, boardId: scope.boardId } });
    await saveOrder(tx, await getOrderedColumns(tx, scope.boardId));
  });
}

export async function move(scope: BoardScope, columnId: string, order: number) {
  return write(scope, async (tx) => {
    const columns = await getOrderedColumns(tx, scope.boardId);
    const index = columns.findIndex((column) => column.id === columnId);
    if (index < 0) throw new NotFoundError('Column', columnId);
    const [column] = columns.splice(index, 1);
    columns.splice(Math.min(order, columns.length), 0, column);
    return saveOrder(tx, columns);
  });
}
