import { db } from '../db';
import { remindersTable, tasksTable } from '../db/schema';
import { type CreateReminderInput, type Reminder } from '../schema';
import { eq } from 'drizzle-orm';

export const createReminder = async (input: CreateReminderInput): Promise<Reminder> => {
  try {
    // Verify the task exists first to prevent foreign key constraint violations
    const existingTask = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, input.task_id))
      .limit(1)
      .execute();

    if (existingTask.length === 0) {
      throw new Error(`Task with id ${input.task_id} not found`);
    }

    // Insert reminder record
    const result = await db.insert(remindersTable)
      .values({
        task_id: input.task_id,
        remind_at: input.remind_at,
        method: input.method,
        status: input.status || 'scheduled' // Use default if not provided
      })
      .returning()
      .execute();

    return result[0];
  } catch (error) {
    console.error('Reminder creation failed:', error);
    throw error;
  }
};