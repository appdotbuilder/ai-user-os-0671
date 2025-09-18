import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, agentEventsTable } from '../db/schema';
import { type GetAgentEventsQuery } from '../schema';
import { getAgentEvents } from '../handlers/get_agent_events';
import { eq } from 'drizzle-orm';

describe('getAgentEvents', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  let testUser: { id: string };
  let testWorkspace: { id: string };
  let otherWorkspace: { id: string };

  beforeEach(async () => {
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
    testUser = userResult[0];

    // Create test workspaces
    const workspaceResults = await db.insert(workspacesTable)
      .values([
        {
          owner_id: testUser.id,
          name: 'Test Workspace',
          settings: {}
        },
        {
          owner_id: testUser.id,
          name: 'Other Workspace',
          settings: {}
        }
      ])
      .returning()
      .execute();
    testWorkspace = workspaceResults[0];
    otherWorkspace = workspaceResults[1];
  });

  it('should get agent events for workspace', async () => {
    // Create test agent events
    await db.insert(agentEventsTable)
      .values([
        {
          workspace_id: testWorkspace.id,
          agent: 'calendar_agent',
          action: 'create_event',
          input: { title: 'Meeting', date: '2024-01-01' },
          output: { success: true },
          status: 'executed'
        },
        {
          workspace_id: testWorkspace.id,
          agent: 'task_agent',
          action: 'create_task',
          input: { title: 'New Task' },
          output: {},
          status: 'draft'
        }
      ])
      .execute();

    const query: GetAgentEventsQuery = {
      workspace_id: testWorkspace.id
    };

    const result = await getAgentEvents(query);

    expect(result).toHaveLength(2);
    
    // Verify basic fields
    expect(result[0].workspace_id).toEqual(testWorkspace.id);
    expect(result[0].agent).toBeDefined();
    expect(result[0].action).toBeDefined();
    expect(result[0].input).toBeDefined();
    expect(result[0].output).toBeDefined();
    expect(result[0].status).toBeDefined();
    expect(result[0].created_at).toBeInstanceOf(Date);
    expect(result[0].id).toBeDefined();

    // Should be ordered by created_at desc (most recent first)
    expect(result[0].created_at >= result[1].created_at).toBe(true);
  });

  it('should filter by status', async () => {
    // Create agent events with different statuses
    await db.insert(agentEventsTable)
      .values([
        {
          workspace_id: testWorkspace.id,
          agent: 'calendar_agent',
          action: 'create_event',
          input: { title: 'Meeting' },
          output: {},
          status: 'executed'
        },
        {
          workspace_id: testWorkspace.id,
          agent: 'task_agent',
          action: 'create_task',
          input: { title: 'Task' },
          output: {},
          status: 'draft'
        },
        {
          workspace_id: testWorkspace.id,
          agent: 'email_agent',
          action: 'send_reminder',
          input: { recipient: 'test@example.com' },
          output: {},
          status: 'awaiting_confirmation'
        }
      ])
      .execute();

    const query: GetAgentEventsQuery = {
      workspace_id: testWorkspace.id,
      status: 'draft'
    };

    const result = await getAgentEvents(query);

    expect(result).toHaveLength(1);
    expect(result[0].status).toEqual('draft');
    expect(result[0].agent).toEqual('task_agent');
  });

  it('should filter by agent', async () => {
    // Create agent events from different agents
    await db.insert(agentEventsTable)
      .values([
        {
          workspace_id: testWorkspace.id,
          agent: 'calendar_agent',
          action: 'create_event',
          input: { title: 'Meeting' },
          output: {},
          status: 'executed'
        },
        {
          workspace_id: testWorkspace.id,
          agent: 'calendar_agent',
          action: 'update_event',
          input: { event_id: 'abc123' },
          output: {},
          status: 'draft'
        },
        {
          workspace_id: testWorkspace.id,
          agent: 'task_agent',
          action: 'create_task',
          input: { title: 'Task' },
          output: {},
          status: 'executed'
        }
      ])
      .execute();

    const query: GetAgentEventsQuery = {
      workspace_id: testWorkspace.id,
      agent: 'calendar_agent'
    };

    const result = await getAgentEvents(query);

    expect(result).toHaveLength(2);
    result.forEach(event => {
      expect(event.agent).toEqual('calendar_agent');
    });
  });

  it('should filter by both status and agent', async () => {
    // Create various agent events
    await db.insert(agentEventsTable)
      .values([
        {
          workspace_id: testWorkspace.id,
          agent: 'calendar_agent',
          action: 'create_event',
          input: { title: 'Meeting' },
          output: {},
          status: 'awaiting_confirmation'
        },
        {
          workspace_id: testWorkspace.id,
          agent: 'calendar_agent',
          action: 'delete_event',
          input: { event_id: 'abc123' },
          output: {},
          status: 'executed'
        },
        {
          workspace_id: testWorkspace.id,
          agent: 'task_agent',
          action: 'create_task',
          input: { title: 'Task' },
          output: {},
          status: 'awaiting_confirmation'
        }
      ])
      .execute();

    const query: GetAgentEventsQuery = {
      workspace_id: testWorkspace.id,
      status: 'awaiting_confirmation',
      agent: 'calendar_agent'
    };

    const result = await getAgentEvents(query);

    expect(result).toHaveLength(1);
    expect(result[0].agent).toEqual('calendar_agent');
    expect(result[0].status).toEqual('awaiting_confirmation');
    expect(result[0].action).toEqual('create_event');
  });

  it('should only return events from specified workspace', async () => {
    // Create events in different workspaces
    await db.insert(agentEventsTable)
      .values([
        {
          workspace_id: testWorkspace.id,
          agent: 'calendar_agent',
          action: 'create_event',
          input: { title: 'Meeting in workspace 1' },
          output: {},
          status: 'executed'
        },
        {
          workspace_id: otherWorkspace.id,
          agent: 'calendar_agent',
          action: 'create_event',
          input: { title: 'Meeting in workspace 2' },
          output: {},
          status: 'executed'
        }
      ])
      .execute();

    const query: GetAgentEventsQuery = {
      workspace_id: testWorkspace.id
    };

    const result = await getAgentEvents(query);

    expect(result).toHaveLength(1);
    expect(result[0].workspace_id).toEqual(testWorkspace.id);
    expect(result[0].input).toEqual({ title: 'Meeting in workspace 1' });
  });

  it('should return empty array when no events match filters', async () => {
    // Create some events
    await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'calendar_agent',
        action: 'create_event',
        input: { title: 'Meeting' },
        output: {},
        status: 'executed'
      })
      .execute();

    const query: GetAgentEventsQuery = {
      workspace_id: testWorkspace.id,
      status: 'error', // No events with this status
      agent: 'nonexistent_agent'
    };

    const result = await getAgentEvents(query);

    expect(result).toHaveLength(0);
  });

  it('should handle complex JSON input and output fields', async () => {
    const complexInput = {
      event: {
        title: 'Complex Meeting',
        attendees: ['user1@example.com', 'user2@example.com'],
        settings: { duration: 60, location: 'Conference Room A' }
      },
      options: { sendInvites: true, createReminder: false }
    };

    const complexOutput = {
      success: true,
      event_id: 'cal_12345',
      invites_sent: ['user1@example.com'],
      errors: []
    };

    await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'calendar_agent',
        action: 'create_complex_event',
        input: complexInput,
        output: complexOutput,
        status: 'executed'
      })
      .execute();

    const query: GetAgentEventsQuery = {
      workspace_id: testWorkspace.id
    };

    const result = await getAgentEvents(query);

    expect(result).toHaveLength(1);
    expect(result[0].input).toEqual(complexInput);
    expect(result[0].output).toEqual(complexOutput);
    expect(result[0].action).toEqual('create_complex_event');
  });

  it('should maintain correct ordering with multiple events', async () => {
    // Create events with slight delays to ensure different timestamps
    const events = [
      {
        workspace_id: testWorkspace.id,
        agent: 'agent1',
        action: 'action1',
        input: { order: 1 },
        output: {},
        status: 'executed' as const
      },
      {
        workspace_id: testWorkspace.id,
        agent: 'agent2',
        action: 'action2',
        input: { order: 2 },
        output: {},
        status: 'draft' as const
      },
      {
        workspace_id: testWorkspace.id,
        agent: 'agent3',
        action: 'action3',
        input: { order: 3 },
        output: {},
        status: 'awaiting_confirmation' as const
      }
    ];

    for (const event of events) {
      await db.insert(agentEventsTable).values(event).execute();
      // Small delay to ensure different timestamps
      await new Promise(resolve => setTimeout(resolve, 10));
    }

    const query: GetAgentEventsQuery = {
      workspace_id: testWorkspace.id
    };

    const result = await getAgentEvents(query);

    expect(result).toHaveLength(3);
    
    // Should be ordered by created_at desc (most recent first)
    for (let i = 0; i < result.length - 1; i++) {
      expect(result[i].created_at >= result[i + 1].created_at).toBe(true);
    }

    // Most recent should be the last inserted (order: 3)
    expect(result[0].input).toEqual({ order: 3 });
  });
});