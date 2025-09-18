import { db } from '../db';
import { tasksTable } from '../db/schema';
import { type GetTasksQuery, type Task } from '../schema';
import { eq, and, type SQL } from 'drizzle-orm';

export async function getTasks(query: GetTasksQuery): Promise<Task[]> {
  try {
    // Build conditions array for filtering
    const conditions: SQL<unknown>[] = [];

    // Workspace is required
    conditions.push(eq(tasksTable.workspace_id, query.workspace_id));

    // Optional filters
    if (query.status) {
      conditions.push(eq(tasksTable.status, query.status));
    }

    if (query.assignee_id) {
      conditions.push(eq(tasksTable.assignee_id, query.assignee_id));
    }

    if (query.priority) {
      conditions.push(eq(tasksTable.priority, query.priority));
    }

    // Execute query with conditions
    const results = await db.select()
      .from(tasksTable)
      .where(conditions.length === 1 ? conditions[0] : and(...conditions))
      .execute();

    return results;
  } catch (error) {
    console.error('Failed to get tasks:', error);
    throw error;
  }
}