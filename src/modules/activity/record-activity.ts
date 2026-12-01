import type { DatabaseClient } from '../../config/prisma.js';

interface ActivityInput {
  projectId: string;
  userId: string;
  action: string;
  details: string;
  taskId?: string | null;
  taskKey?: string | null;
}

export async function recordActivity(input: ActivityInput, db: Pick<DatabaseClient, 'activityLog'>): Promise<void> {
  await db.activityLog.create({ data: input });
}
