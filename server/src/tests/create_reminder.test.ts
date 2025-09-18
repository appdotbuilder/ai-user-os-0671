import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, tasksTable, remindersTable } from '../db/schema';
import { type CreateReminderInput } from '../schema';
import { createReminder } from '../handlers/create_reminder';
import { eq } from 'drizzle-orm';

// Test data setup
const testUser = {
  email: 'test@example.com',
  display_name: 'Test User',
  timezone: 'America/New_York',
  llm_provider: 'openai' as const,
  llm_model: 'gpt-4'
};

const testWorkspace = {
  name: 'Test Workspace',
  settings: { theme: 'dark' }
};

const testTask = {
  title: 'Test Task',
  description: 'A task for testing reminders',
  status: 'todo' as const,
  priority: 'high' as const,
  due_at: new Date('2024-12-31T10:00:00Z')
};

describe('createReminder', () => {
  let userId: string;
  let workspaceId: string;
  let taskId: string;

  beforeEach(async () => {
    await createDB();

    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    userId = userResult[0].id;

    const workspaceResult = await db.insert(workspacesTable)
      .values({
        ...testWorkspace,
        owner_id: userId
      })
      .returning()
      .execute();
    workspaceId = workspaceResult[0].id;

    const taskResult = await db.insert(tasksTable)
      .values({
        ...testTask,
        workspace_id: workspaceId,
        assignee_id: userId
      })
      .returning()
      .execute();
    taskId = taskResult[0].id;
  });

  afterEach(resetDB);

  it('should create a reminder with all fields', async () => {
    const remindAt = new Date('2024-12-30T09:00:00Z');
    const testInput: CreateReminderInput = {
      task_id: taskId,
      remind_at: remindAt,
      method: 'email',
      status: 'scheduled'
    };

    const result = await createReminder(testInput);

    // Verify returned reminder
    expect(result.id).toBeDefined();
    expect(result.task_id).toEqual(taskId);
    expect(result.remind_at).toEqual(remindAt);
    expect(result.method).toEqual('email');
    expect(result.status).toEqual('scheduled');
    expect(result.created_at).toBeInstanceOf(Date);
  });

  it('should create a reminder with default status', async () => {
    const remindAt = new Date('2024-12-30T09:00:00Z');
    const testInput: CreateReminderInput = {
      task_id: taskId,
      remind_at: remindAt,
      method: 'app_push'
      // status not provided - should default to 'scheduled'
    };

    const result = await createReminder(testInput);

    expect(result.status).toEqual('scheduled');
    expect(result.method).toEqual('app_push');
  });

  it('should save reminder to database correctly', async () => {
    const remindAt = new Date('2024-12-30T09:00:00Z');
    const testInput: CreateReminderInput = {
      task_id: taskId,
      remind_at: remindAt,
      method: 'calendar',
      status: 'sent'
    };

    const result = await createReminder(testInput);

    // Verify database record
    const reminders = await db.select()
      .from(remindersTable)
      .where(eq(remindersTable.id, result.id))
      .execute();

    expect(reminders).toHaveLength(1);
    const dbReminder = reminders[0];
    expect(dbReminder.task_id).toEqual(taskId);
    expect(dbReminder.remind_at).toEqual(remindAt);
    expect(dbReminder.method).toEqual('calendar');
    expect(dbReminder.status).toEqual('sent');
    expect(dbReminder.created_at).toBeInstanceOf(Date);
  });

  it('should throw error when task does not exist', async () => {
    const nonExistentTaskId = crypto.randomUUID();
    const testInput: CreateReminderInput = {
      task_id: nonExistentTaskId,
      remind_at: new Date('2024-12-30T09:00:00Z'),
      method: 'email'
    };

    await expect(createReminder(testInput)).rejects.toThrow(/Task with id .* not found/);
  });

  it('should handle all reminder methods correctly', async () => {
    const remindAt = new Date('2024-12-30T09:00:00Z');
    const methods = ['app_push', 'email', 'calendar'] as const;

    for (const method of methods) {
      const testInput: CreateReminderInput = {
        task_id: taskId,
        remind_at: remindAt,
        method: method
      };

      const result = await createReminder(testInput);
      expect(result.method).toEqual(method);
    }
  });

  it('should handle all reminder statuses correctly', async () => {
    const remindAt = new Date('2024-12-30T09:00:00Z');
    const statuses = ['scheduled', 'sent', 'cancelled'] as const;

    for (const status of statuses) {
      const testInput: CreateReminderInput = {
        task_id: taskId,
        remind_at: remindAt,
        method: 'email',
        status: status
      };

      const result = await createReminder(testInput);
      expect(result.status).toEqual(status);
    }
  });

  it('should handle future and past reminder dates', async () => {
    const futureDate = new Date('2025-12-30T09:00:00Z');
    const pastDate = new Date('2023-12-30T09:00:00Z');

    // Test future date
    const futureInput: CreateReminderInput = {
      task_id: taskId,
      remind_at: futureDate,
      method: 'email'
    };

    const futureResult = await createReminder(futureInput);
    expect(futureResult.remind_at).toEqual(futureDate);

    // Test past date
    const pastInput: CreateReminderInput = {
      task_id: taskId,
      remind_at: pastDate,
      method: 'app_push'
    };

    const pastResult = await createReminder(pastInput);
    expect(pastResult.remind_at).toEqual(pastDate);
  });
});