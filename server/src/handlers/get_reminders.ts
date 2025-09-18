import { db } from '../db';
import { remindersTable, tasksTable, workspacesTable } from '../db/schema';
import { type Reminder } from '../schema';
import { eq, gte, and } from 'drizzle-orm';

export async function getUpcomingReminders(userId: string, limit?: number): Promise<Reminder[]> {
  try {
    // Build conditions for upcoming reminders
    const now = new Date();
    const conditions = [
      eq(tasksTable.assignee_id, userId), // Only reminders for tasks assigned to this user
      gte(remindersTable.remind_at, now), // Only future reminders
      eq(remindersTable.status, 'scheduled') // Only scheduled reminders
    ];

    // Build query step by step
    const baseQuery = db.select({
      id: remindersTable.id,
      task_id: remindersTable.task_id,
      remind_at: remindersTable.remind_at,
      method: remindersTable.method,
      status: remindersTable.status,
      created_at: remindersTable.created_at
    })
      .from(remindersTable)
      .innerJoin(tasksTable, eq(remindersTable.task_id, tasksTable.id))
      .innerJoin(workspacesTable, eq(tasksTable.workspace_id, workspacesTable.id))
      .where(and(...conditions))
      .orderBy(remindersTable.remind_at);

    // Apply limit if provided
    const finalQuery = limit ? baseQuery.limit(limit) : baseQuery;

    const results = await finalQuery.execute();

    return results;
  } catch (error) {
    console.error('Get upcoming reminders failed:', error);
    throw error;
  }
}