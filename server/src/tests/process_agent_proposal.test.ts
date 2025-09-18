import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, agentEventsTable } from '../db/schema';
import { processAgentProposal } from '../handlers/process_agent_proposal';
import { eq } from 'drizzle-orm';

// Test data
let testUserId: string;
let testWorkspaceId: string;

const testAgentName = 'calendar_agent';
const testInputData = {
  workspace_id: '', // Will be set in beforeEach
  action: 'create_meeting',
  title: 'Team Standup',
  start: '2024-01-15T10:00:00Z',
  end: '2024-01-15T10:30:00Z',
  attendees: ['john@example.com', 'jane@example.com']
};

describe('processAgentProposal', () => {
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

    testUserId = userResult[0].id;

    // Create test workspace
    const workspaceResult = await db.insert(workspacesTable)
      .values({
        owner_id: testUserId,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();

    testWorkspaceId = workspaceResult[0].id;
    testInputData.workspace_id = testWorkspaceId;
  });

  afterEach(resetDB);

  it('should create a draft agent event', async () => {
    const result = await processAgentProposal(testAgentName, testInputData);

    // Verify return value
    expect(result.agent_event_id).toBeDefined();
    expect(typeof result.agent_event_id).toBe('string');

    // Verify agent event was created in database
    const agentEvents = await db.select()
      .from(agentEventsTable)
      .where(eq(agentEventsTable.id, result.agent_event_id))
      .execute();

    expect(agentEvents).toHaveLength(1);
    const agentEvent = agentEvents[0];

    expect(agentEvent.workspace_id).toEqual(testWorkspaceId);
    expect(agentEvent.agent).toEqual('calendar_agent');
    expect(agentEvent.action).toEqual('create_meeting');
    expect(agentEvent.input).toEqual({
      title: 'Team Standup',
      start: '2024-01-15T10:00:00Z',
      end: '2024-01-15T10:30:00Z',
      attendees: ['john@example.com', 'jane@example.com']
    });
    expect(agentEvent.output).toEqual({});
    expect(agentEvent.status).toEqual('draft');
    expect(agentEvent.created_at).toBeInstanceOf(Date);
  });

  it('should handle complex input data structures', async () => {
    const complexInputData = {
      workspace_id: testWorkspaceId,
      action: 'create_tasks',
      tasks: [
        {
          title: 'Review proposal',
          priority: 'high',
          due_date: '2024-01-20T17:00:00Z',
          assignee: 'user123'
        },
        {
          title: 'Schedule follow-up',
          priority: 'med',
          due_date: null,
          assignee: 'user456',
          nested_data: {
            meeting_type: 'virtual',
            duration_minutes: 30
          }
        }
      ],
      metadata: {
        source: 'meeting_notes',
        confidence: 0.95
      }
    };

    const result = await processAgentProposal('task_agent', complexInputData);

    // Verify agent event was created with complex data
    const agentEvents = await db.select()
      .from(agentEventsTable)
      .where(eq(agentEventsTable.id, result.agent_event_id))
      .execute();

    expect(agentEvents).toHaveLength(1);
    const agentEvent = agentEvents[0];

    expect(agentEvent.agent).toEqual('task_agent');
    expect(agentEvent.action).toEqual('create_tasks');
    expect(agentEvent.input).toEqual({
      tasks: complexInputData.tasks,
      metadata: complexInputData.metadata
    });
    expect(agentEvent.status).toEqual('draft');
  });

  it('should handle different agent types and actions', async () => {
    const testCases = [
      {
        agentName: 'email_agent',
        inputData: {
          workspace_id: testWorkspaceId,
          action: 'send_summary',
          recipient: 'manager@company.com',
          subject: 'Weekly Summary'
        }
      },
      {
        agentName: 'note_agent',
        inputData: {
          workspace_id: testWorkspaceId,
          action: 'extract_entities',
          note_id: 'note-123',
          content: 'Meeting notes with action items'
        }
      },
      {
        agentName: 'reminder_agent',
        inputData: {
          workspace_id: testWorkspaceId,
          action: 'schedule_reminder',
          task_id: 'task-456',
          remind_at: '2024-01-18T09:00:00Z'
        }
      }
    ];

    const results = [];
    for (const testCase of testCases) {
      const result = await processAgentProposal(testCase.agentName, testCase.inputData);
      results.push(result);

      // Verify each event was created correctly
      const agentEvents = await db.select()
        .from(agentEventsTable)
        .where(eq(agentEventsTable.id, result.agent_event_id))
        .execute();

      expect(agentEvents).toHaveLength(1);
      expect(agentEvents[0].agent).toEqual(testCase.agentName);
      expect(agentEvents[0].action).toEqual(testCase.inputData.action);
      
      // Expected input should exclude workspace_id and action
      const { workspace_id, action, ...expectedInput } = testCase.inputData;
      expect(agentEvents[0].input).toEqual(expectedInput);
      expect(agentEvents[0].status).toEqual('draft');
    }

    // Verify all events were created uniquely
    expect(results).toHaveLength(3);
    const uniqueIds = new Set(results.map(r => r.agent_event_id));
    expect(uniqueIds.size).toBe(3);
  });

  it('should always create events with draft status', async () => {
    // Create multiple proposals to ensure they all get draft status
    const proposals = [
      {
        agentName: 'agent1',
        inputData: { ...testInputData, action: 'action1' }
      },
      {
        agentName: 'agent2', 
        inputData: { ...testInputData, action: 'action2' }
      },
      {
        agentName: 'agent3',
        inputData: { ...testInputData, action: 'action3' }
      }
    ];

    const results = [];
    for (const proposal of proposals) {
      const result = await processAgentProposal(proposal.agentName, proposal.inputData);
      results.push(result);
    }

    // Verify all events have draft status
    for (const result of results) {
      const agentEvents = await db.select()
        .from(agentEventsTable)
        .where(eq(agentEventsTable.id, result.agent_event_id))
        .execute();

      expect(agentEvents).toHaveLength(1);
      expect(agentEvents[0].status).toEqual('draft');
      expect(agentEvents[0].output).toEqual({});
    }
  });

  it('should preserve input data exactly as provided', async () => {
    const inputWithSpecialChars = {
      workspace_id: testWorkspaceId,
      action: 'test_action',
      text_with_quotes: 'He said "Hello World"',
      unicode_text: 'Testing émojis 🚀 and spëcial chars',
      numbers: [1, 2.5, -3, 0],
      boolean_values: [true, false],
      null_value: null,
      nested: {
        array: ['a', 'b', 'c'],
        object: { key: 'value' }
      }
    };

    const result = await processAgentProposal('test_agent', inputWithSpecialChars);

    const agentEvents = await db.select()
      .from(agentEventsTable)
      .where(eq(agentEventsTable.id, result.agent_event_id))
      .execute();

    expect(agentEvents).toHaveLength(1);
    
    // Expected input should exclude workspace_id and action
    const { workspace_id, action, ...expectedInput } = inputWithSpecialChars;
    expect(agentEvents[0].input).toEqual(expectedInput);
  });

  it('should throw error for invalid workspace_id', async () => {
    const invalidInputData = {
      workspace_id: '00000000-0000-0000-0000-000000000000', // Non-existent UUID
      action: 'test_action',
      test: 'data'
    };

    await expect(processAgentProposal('test_agent', invalidInputData)).rejects.toThrow(/violates foreign key constraint/i);
  });

  it('should throw error when workspace_id is missing', async () => {
    const inputDataMissingWorkspaceId = {
      action: 'test_action',
      test: 'data'
    };

    await expect(processAgentProposal('test_agent', inputDataMissingWorkspaceId)).rejects.toThrow(/workspace_id and action are required/i);
  });

  it('should throw error when action is missing', async () => {
    const inputDataMissingAction = {
      workspace_id: testWorkspaceId,
      test: 'data'
    };

    await expect(processAgentProposal('test_agent', inputDataMissingAction)).rejects.toThrow(/workspace_id and action are required/i);
  });
});