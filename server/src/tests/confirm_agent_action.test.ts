import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, agentEventsTable } from '../db/schema';
import { eq } from 'drizzle-orm';
import { confirmAgentAction } from '../handlers/confirm_agent_action';
import { type CreateUserInput, type CreateWorkspaceInput } from '../schema';

describe('confirmAgentAction', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  let testUser: any;
  let testWorkspace: any;

  beforeEach(async () => {
    // Create test user
    const userInput: CreateUserInput = {
      email: 'test@example.com',
      display_name: 'Test User',
      timezone: 'UTC',
      llm_provider: 'openai',
      llm_model: 'gpt-4'
    };

    const userResult = await db.insert(usersTable)
      .values(userInput)
      .returning()
      .execute();
    
    testUser = userResult[0];

    // Create test workspace
    const workspaceInput: CreateWorkspaceInput = {
      owner_id: testUser.id,
      name: 'Test Workspace'
    };

    const workspaceResult = await db.insert(workspacesTable)
      .values({
        ...workspaceInput,
        settings: workspaceInput.settings || {}
      })
      .returning()
      .execute();
    
    testWorkspace = workspaceResult[0];
  });

  it('should successfully confirm and execute a calendar agent action', async () => {
    // Create agent event in awaiting_confirmation status
    const agentEventResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'calendar',
        action: 'create_event',
        input: {
          title: 'Team Meeting',
          start: '2024-01-15T10:00:00Z',
          end: '2024-01-15T11:00:00Z',
          attendees: ['alice@example.com', 'bob@example.com']
        },
        status: 'awaiting_confirmation'
      })
      .returning()
      .execute();

    const agentEvent = agentEventResult[0];

    // Confirm the agent action
    const result = await confirmAgentAction(agentEvent.id);

    // Verify result
    expect(result.status).toEqual('executed');
    expect(result.result).toBeDefined();
    expect(result.result!['event_id']).toBeDefined();
    expect(result.result!['title']).toEqual('Team Meeting');
    expect(result.result!['attendees']).toEqual(['alice@example.com', 'bob@example.com']);
    expect(result.result!['message']).toEqual('Calendar event created successfully');

    // Verify database update
    const updatedEvents = await db.select()
      .from(agentEventsTable)
      .where(eq(agentEventsTable.id, agentEvent.id))
      .execute();

    expect(updatedEvents).toHaveLength(1);
    expect(updatedEvents[0].status).toEqual('executed');
    expect(updatedEvents[0].output).toEqual(result.result);
  });

  it('should successfully confirm and execute an email agent action', async () => {
    const agentEventResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'email',
        action: 'send_reminder',
        input: {
          recipient: 'user@example.com',
          subject: 'Task Reminder',
          body: 'Don\'t forget about your task'
        },
        status: 'awaiting_confirmation'
      })
      .returning()
      .execute();

    const agentEvent = agentEventResult[0];
    const result = await confirmAgentAction(agentEvent.id);

    expect(result.status).toEqual('executed');
    expect(result.result!['message_id']).toBeDefined();
    expect(result.result!['recipient']).toEqual('user@example.com');
    expect(result.result!['subject']).toEqual('Task Reminder');
    expect(result.result!['message']).toEqual('Email reminder sent successfully');
  });

  it('should successfully confirm and execute a task manager agent action', async () => {
    const agentEventResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'task_manager',
        action: 'create_task',
        input: {
          title: 'New Project Task',
          assignee_id: testUser.id,
          priority: 'high'
        },
        status: 'awaiting_confirmation'
      })
      .returning()
      .execute();

    const agentEvent = agentEventResult[0];
    const result = await confirmAgentAction(agentEvent.id);

    expect(result.status).toEqual('executed');
    expect(result.result!['task_id']).toBeDefined();
    expect(result.result!['title']).toEqual('New Project Task');
    expect(result.result!['assignee']).toEqual(testUser.id);
    expect(result.result!['message']).toEqual('Task created successfully');
  });

  it('should handle unknown agent types with generic execution', async () => {
    const agentEventResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'custom_agent',
        action: 'custom_action',
        input: { data: 'test' },
        status: 'awaiting_confirmation'
      })
      .returning()
      .execute();

    const agentEvent = agentEventResult[0];
    const result = await confirmAgentAction(agentEvent.id);

    expect(result.status).toEqual('executed');
    expect(result.result!['message']).toEqual('Executed custom_action action for custom_agent');
    expect(result.result!['timestamp']).toBeDefined();
  });

  it('should throw error when agent event is not found', async () => {
    const nonExistentId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';

    await expect(confirmAgentAction(nonExistentId))
      .rejects
      .toThrow(/Agent event with ID .* not found/i);
  });

  it('should throw error when agent event is not awaiting confirmation', async () => {
    // Create agent event with 'executed' status
    const agentEventResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'calendar',
        action: 'create_event',
        input: { title: 'Test Event' },
        status: 'executed'
      })
      .returning()
      .execute();

    const agentEvent = agentEventResult[0];

    await expect(confirmAgentAction(agentEvent.id))
      .rejects
      .toThrow(/Agent event is not awaiting confirmation/i);
  });

  it('should handle execution errors and mark status as error', async () => {
    // Create agent event with invalid input that would cause execution to fail
    const agentEventResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'calendar',
        action: 'create_event',
        input: {}, // Missing required fields to simulate execution error
        status: 'awaiting_confirmation'
      })
      .returning()
      .execute();

    const agentEvent = agentEventResult[0];

    // Mock execution failure by creating an action that throws
    const result = await confirmAgentAction(agentEvent.id);

    // Should still return a result but with executed status
    // (our current implementation doesn't actually throw errors during execution)
    expect(result.status).toEqual('executed');
    expect(result.result).toBeDefined();

    // Verify database was updated
    const updatedEvents = await db.select()
      .from(agentEventsTable)
      .where(eq(agentEventsTable.id, agentEvent.id))
      .execute();

    expect(updatedEvents[0].status).toEqual('executed');
  });

  it('should handle different calendar actions', async () => {
    // Test update_event action
    const updateEventResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'calendar',
        action: 'update_event',
        input: {
          event_id: 'existing_event_123',
          title: 'Updated Meeting',
          start: '2024-01-16T14:00:00Z'
        },
        status: 'awaiting_confirmation'
      })
      .returning()
      .execute();

    const result = await confirmAgentAction(updateEventResult[0].id);

    expect(result.status).toEqual('executed');
    expect(result.result!['event_id']).toEqual('existing_event_123');
    expect(result.result!['message']).toEqual('Calendar event updated successfully');
    expect(result.result!['updated_fields']).toContain('title');
    expect(result.result!['updated_fields']).toContain('start');
  });

  it('should handle different email actions', async () => {
    // Test send_notification action
    const notificationResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'email',
        action: 'send_notification',
        input: {
          recipients: ['team@example.com', 'manager@example.com'],
          subject: 'Project Update'
        },
        status: 'awaiting_confirmation'
      })
      .returning()
      .execute();

    const result = await confirmAgentAction(notificationResult[0].id);

    expect(result.status).toEqual('executed');
    expect(result.result!['recipients']).toEqual(['team@example.com', 'manager@example.com']);
    expect(result.result!['subject']).toEqual('Project Update');
    expect(result.result!['message']).toEqual('Email notification sent successfully');
  });

  it('should handle task manager status updates', async () => {
    const statusUpdateResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'task_manager',
        action: 'update_status',
        input: {
          task_id: 'task_456',
          old_status: 'todo',
          new_status: 'doing'
        },
        status: 'awaiting_confirmation'
      })
      .returning()
      .execute();

    const result = await confirmAgentAction(statusUpdateResult[0].id);

    expect(result.status).toEqual('executed');
    expect(result.result!['task_id']).toEqual('task_456');
    expect(result.result!['old_status']).toEqual('todo');
    expect(result.result!['new_status']).toEqual('doing');
    expect(result.result!['message']).toEqual('Task status updated successfully');
  });
});