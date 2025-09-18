import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, tasksTable, remindersTable } from '../db/schema';
import { getUpcomingReminders } from '../handlers/get_reminders';

// Helper function to create test data
const createTestUser = async () => {
  const result = await db.insert(usersTable).values({
    email: 'test@example.com',
    display_name: 'Test User',
    timezone: 'UTC',
    llm_provider: 'openai',
    llm_model: 'gpt-4'
  }).returning().execute();
  return result[0];
};

const createTestWorkspace = async (ownerId: string) => {
  const result = await db.insert(workspacesTable).values({
    owner_id: ownerId,
    name: 'Test Workspace',
    settings: {}
  }).returning().execute();
  return result[0];
};

const createTestTask = async (workspaceId: string, assigneeId: string) => {
  const result = await db.insert(tasksTable).values({
    workspace_id: workspaceId,
    title: 'Test Task',
    priority: 'high',
    status: 'todo',
    assignee_id: assigneeId
  }).returning().execute();
  return result[0];
};

const createTestReminder = async (taskId: string, remindAt: Date, status: 'scheduled' | 'sent' | 'cancelled' = 'scheduled') => {
  const result = await db.insert(remindersTable).values({
    task_id: taskId,
    remind_at: remindAt,
    method: 'app_push',
    status
  }).returning().execute();
  return result[0];
};

describe('getUpcomingReminders', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return upcoming reminders for user tasks', async () => {
    // Create test data
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);
    const task = await createTestTask(workspace.id, user.id);
    
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const reminder = await createTestReminder(task.id, tomorrow);

    // Test the handler
    const result = await getUpcomingReminders(user.id);

    expect(result).toHaveLength(1);
    expect(result[0].id).toEqual(reminder.id);
    expect(result[0].task_id).toEqual(task.id);
    expect(result[0].remind_at).toEqual(tomorrow);
    expect(result[0].method).toEqual('app_push');
    expect(result[0].status).toEqual('scheduled');
  });

  it('should return empty array when no upcoming reminders exist', async () => {
    const user = await createTestUser();

    const result = await getUpcomingReminders(user.id);

    expect(result).toHaveLength(0);
  });

  it('should not return past reminders', async () => {
    // Create test data
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);
    const task = await createTestTask(workspace.id, user.id);
    
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    
    await createTestReminder(task.id, yesterday);

    // Test the handler
    const result = await getUpcomingReminders(user.id);

    expect(result).toHaveLength(0);
  });

  it('should not return non-scheduled reminders', async () => {
    // Create test data
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);
    const task = await createTestTask(workspace.id, user.id);
    
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    // Create reminders with different statuses
    await createTestReminder(task.id, tomorrow, 'sent');
    await createTestReminder(task.id, tomorrow, 'cancelled');

    // Test the handler
    const result = await getUpcomingReminders(user.id);

    expect(result).toHaveLength(0);
  });

  it('should not return reminders for tasks assigned to other users', async () => {
    // Create test users
    const user1 = await createTestUser();
    const user2 = await db.insert(usersTable).values({
      email: 'user2@example.com',
      display_name: 'User 2',
      timezone: 'UTC',
      llm_provider: 'openai',
      llm_model: 'gpt-4'
    }).returning().execute().then(r => r[0]);
    
    const workspace = await createTestWorkspace(user1.id);
    
    // Create task assigned to user2
    const task = await createTestTask(workspace.id, user2.id);
    
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    await createTestReminder(task.id, tomorrow);

    // Test the handler for user1 - should not see user2's reminders
    const result = await getUpcomingReminders(user1.id);

    expect(result).toHaveLength(0);
  });

  it('should return reminders ordered by remind_at ascending', async () => {
    // Create test data
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);
    const task1 = await createTestTask(workspace.id, user.id);
    const task2 = await createTestTask(workspace.id, user.id);
    
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const dayAfterTomorrow = new Date();
    dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 2);
    
    // Create reminders in reverse order
    const laterReminder = await createTestReminder(task2.id, dayAfterTomorrow);
    const earlierReminder = await createTestReminder(task1.id, tomorrow);

    // Test the handler
    const result = await getUpcomingReminders(user.id);

    expect(result).toHaveLength(2);
    expect(result[0].id).toEqual(earlierReminder.id);
    expect(result[1].id).toEqual(laterReminder.id);
  });

  it('should respect limit parameter', async () => {
    // Create test data
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);
    
    // Create multiple tasks and reminders
    const task1 = await createTestTask(workspace.id, user.id);
    const task2 = await createTestTask(workspace.id, user.id);
    const task3 = await createTestTask(workspace.id, user.id);
    
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    await createTestReminder(task1.id, tomorrow);
    await createTestReminder(task2.id, tomorrow);
    await createTestReminder(task3.id, tomorrow);

    // Test with limit
    const result = await getUpcomingReminders(user.id, 2);

    expect(result).toHaveLength(2);
  });

  it('should work across multiple workspaces', async () => {
    // Create test data
    const user = await createTestUser();
    const workspace1 = await createTestWorkspace(user.id);
    const workspace2 = await createTestWorkspace(user.id);
    
    const task1 = await createTestTask(workspace1.id, user.id);
    const task2 = await createTestTask(workspace2.id, user.id);
    
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    await createTestReminder(task1.id, tomorrow);
    await createTestReminder(task2.id, tomorrow);

    // Test the handler
    const result = await getUpcomingReminders(user.id);

    expect(result).toHaveLength(2);
  });
});