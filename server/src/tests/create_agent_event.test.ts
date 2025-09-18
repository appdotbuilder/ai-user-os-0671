import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, agentEventsTable } from '../db/schema';
import { type CreateAgentEventInput } from '../schema';
import { createAgentEvent } from '../handlers/create_agent_event';
import { eq } from 'drizzle-orm';

describe('createAgentEvent', () => {
  let userId: string;
  let workspaceId: string;

  beforeEach(async () => {
    await createDB();
    
    // Create test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        display_name: 'Test User',
        timezone: 'UTC',
        llm_provider: 'openai',
        llm_model: 'gpt-4'
      })
      .returning()
      .execute();
    
    userId = userResult[0].id;

    // Create test workspace
    const workspaceResult = await db.insert(workspacesTable)
      .values({
        owner_id: userId,
        name: 'Test Workspace',
        settings: { theme: 'dark' }
      })
      .returning()
      .execute();
    
    workspaceId = workspaceResult[0].id;
  });

  afterEach(resetDB);

  const testInput: CreateAgentEventInput = {
    workspace_id: '', // Will be set dynamically
    agent: 'calendar_agent',
    action: 'create_meeting',
    input: { title: 'Team Standup', duration: '30m' }
  };

  it('should create an agent event with default values', async () => {
    const input = { ...testInput, workspace_id: workspaceId };
    const result = await createAgentEvent(input);

    // Basic field validation
    expect(result.workspace_id).toEqual(workspaceId);
    expect(result.agent).toEqual('calendar_agent');
    expect(result.action).toEqual('create_meeting');
    expect(result.input).toEqual({ title: 'Team Standup', duration: '30m' });
    expect(result.output).toEqual({});
    expect(result.status).toEqual('draft');
    expect(result.id).toBeDefined();
    expect(result.created_at).toBeInstanceOf(Date);
  });

  it('should create an agent event with custom output and status', async () => {
    const input: CreateAgentEventInput = {
      ...testInput,
      workspace_id: workspaceId,
      output: { meeting_id: '123', calendar_link: 'https://cal.com/meeting' },
      status: 'executed'
    };

    const result = await createAgentEvent(input);

    expect(result.workspace_id).toEqual(workspaceId);
    expect(result.agent).toEqual('calendar_agent');
    expect(result.action).toEqual('create_meeting');
    expect(result.input).toEqual({ title: 'Team Standup', duration: '30m' });
    expect(result.output).toEqual({ meeting_id: '123', calendar_link: 'https://cal.com/meeting' });
    expect(result.status).toEqual('executed');
    expect(result.id).toBeDefined();
    expect(result.created_at).toBeInstanceOf(Date);
  });

  it('should save agent event to database', async () => {
    const input = { ...testInput, workspace_id: workspaceId };
    const result = await createAgentEvent(input);

    // Query the database to verify the record was saved
    const agentEvents = await db.select()
      .from(agentEventsTable)
      .where(eq(agentEventsTable.id, result.id))
      .execute();

    expect(agentEvents).toHaveLength(1);
    expect(agentEvents[0].workspace_id).toEqual(workspaceId);
    expect(agentEvents[0].agent).toEqual('calendar_agent');
    expect(agentEvents[0].action).toEqual('create_meeting');
    expect(agentEvents[0].input).toEqual({ title: 'Team Standup', duration: '30m' });
    expect(agentEvents[0].output).toEqual({});
    expect(agentEvents[0].status).toEqual('draft');
    expect(agentEvents[0].created_at).toBeInstanceOf(Date);
  });

  it('should handle complex input and output objects', async () => {
    const complexInput: CreateAgentEventInput = {
      workspace_id: workspaceId,
      agent: 'task_agent',
      action: 'create_task_with_reminders',
      input: {
        task: {
          title: 'Review quarterly report',
          priority: 'high',
          due_date: '2024-01-15'
        },
        reminders: [
          { type: 'email', hours_before: 24 },
          { type: 'app_push', hours_before: 2 }
        ]
      },
      output: {
        task_id: 'task_456',
        reminder_ids: ['rem_1', 'rem_2'],
        notifications_scheduled: true
      },
      status: 'awaiting_confirmation'
    };

    const result = await createAgentEvent(complexInput);

    expect(result.workspace_id).toEqual(workspaceId);
    expect(result.agent).toEqual('task_agent');
    expect(result.action).toEqual('create_task_with_reminders');
    expect(result.input).toEqual(complexInput.input);
    expect(result.output).toEqual(complexInput.output!);
    expect(result.status).toEqual('awaiting_confirmation');
  });

  it('should handle different agent event statuses', async () => {
    const statuses = ['draft', 'awaiting_confirmation', 'executed', 'error'] as const;

    for (const status of statuses) {
      const input: CreateAgentEventInput = {
        workspace_id: workspaceId,
        agent: 'test_agent',
        action: `test_action_${status}`,
        input: { test: true },
        status: status
      };

      const result = await createAgentEvent(input);
      expect(result.status).toEqual(status);
    }
  });

  it('should throw error for invalid workspace_id foreign key', async () => {
    const input: CreateAgentEventInput = {
      workspace_id: '00000000-0000-0000-0000-000000000000',
      agent: 'test_agent',
      action: 'test_action',
      input: { test: true }
    };

    await expect(createAgentEvent(input)).rejects.toThrow(/violates foreign key constraint/i);
  });
});