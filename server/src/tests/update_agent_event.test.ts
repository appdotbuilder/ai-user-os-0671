import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, agentEventsTable } from '../db/schema';
import { type UpdateAgentEventInput, type CreateUserInput, type CreateWorkspaceInput, type CreateAgentEventInput } from '../schema';
import { updateAgentEvent } from '../handlers/update_agent_event';
import { eq } from 'drizzle-orm';

// Helper function to create a test user
const createTestUser = async (): Promise<string> => {
  const userData: CreateUserInput = {
    email: 'test@example.com',
    display_name: 'Test User',
    timezone: 'UTC',
    llm_provider: 'openai',
    llm_model: 'gpt-4'
  };

  const result = await db.insert(usersTable)
    .values(userData)
    .returning()
    .execute();

  return result[0].id;
};

// Helper function to create a test workspace
const createTestWorkspace = async (ownerId: string): Promise<string> => {
  const workspaceData: CreateWorkspaceInput = {
    owner_id: ownerId,
    name: 'Test Workspace',
    settings: { theme: 'dark' }
  };

  const result = await db.insert(workspacesTable)
    .values({
      ...workspaceData,
      settings: workspaceData.settings || {}
    })
    .returning()
    .execute();

  return result[0].id;
};

// Helper function to create a test agent event
const createTestAgentEvent = async (workspaceId: string): Promise<string> => {
  const agentEventData: CreateAgentEventInput = {
    workspace_id: workspaceId,
    agent: 'calendar_agent',
    action: 'create_meeting',
    input: { title: 'Test Meeting', date: '2024-01-01' },
    output: {},
    status: 'draft'
  };

  const result = await db.insert(agentEventsTable)
    .values({
      ...agentEventData,
      input: agentEventData.input,
      output: agentEventData.output || {},
      status: agentEventData.status || 'draft'
    })
    .returning()
    .execute();

  return result[0].id;
};

describe('updateAgentEvent', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should update agent event output successfully', async () => {
    // Create prerequisite data
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    const agentEventId = await createTestAgentEvent(workspaceId);

    // Test input
    const updateInput: UpdateAgentEventInput = {
      id: agentEventId,
      output: { meeting_id: '12345', calendar_url: 'https://cal.example.com' }
    };

    // Update the agent event
    const result = await updateAgentEvent(updateInput);

    // Verify the result
    expect(result).toBeTruthy();
    expect(result!.id).toEqual(agentEventId);
    expect(result!.output).toEqual({ meeting_id: '12345', calendar_url: 'https://cal.example.com' });
    expect(result!.agent).toEqual('calendar_agent');
    expect(result!.action).toEqual('create_meeting');
    expect(result!.workspace_id).toEqual(workspaceId);
    expect(result!.created_at).toBeInstanceOf(Date);
  });

  it('should update agent event status successfully', async () => {
    // Create prerequisite data
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    const agentEventId = await createTestAgentEvent(workspaceId);

    // Test input
    const updateInput: UpdateAgentEventInput = {
      id: agentEventId,
      status: 'executed'
    };

    // Update the agent event
    const result = await updateAgentEvent(updateInput);

    // Verify the result
    expect(result).toBeTruthy();
    expect(result!.id).toEqual(agentEventId);
    expect(result!.status).toEqual('executed');
    expect(result!.agent).toEqual('calendar_agent');
    expect(result!.action).toEqual('create_meeting');
    expect(result!.workspace_id).toEqual(workspaceId);
  });

  it('should update both output and status simultaneously', async () => {
    // Create prerequisite data
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    const agentEventId = await createTestAgentEvent(workspaceId);

    // Test input
    const updateInput: UpdateAgentEventInput = {
      id: agentEventId,
      output: { result: 'success', data: { id: 'abc123' } },
      status: 'executed'
    };

    // Update the agent event
    const result = await updateAgentEvent(updateInput);

    // Verify the result
    expect(result).toBeTruthy();
    expect(result!.id).toEqual(agentEventId);
    expect(result!.output).toEqual({ result: 'success', data: { id: 'abc123' } });
    expect(result!.status).toEqual('executed');
    expect(result!.agent).toEqual('calendar_agent');
    expect(result!.action).toEqual('create_meeting');
    expect(result!.workspace_id).toEqual(workspaceId);
  });

  it('should save updates to database correctly', async () => {
    // Create prerequisite data
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    const agentEventId = await createTestAgentEvent(workspaceId);

    // Test input
    const updateInput: UpdateAgentEventInput = {
      id: agentEventId,
      output: { success: true },
      status: 'awaiting_confirmation'
    };

    // Update the agent event
    const result = await updateAgentEvent(updateInput);

    // Query directly from database to verify persistence
    const agentEvents = await db.select()
      .from(agentEventsTable)
      .where(eq(agentEventsTable.id, agentEventId))
      .execute();

    expect(agentEvents).toHaveLength(1);
    const savedEvent = agentEvents[0];
    expect(savedEvent.id).toEqual(agentEventId);
    expect(savedEvent.output).toEqual({ success: true });
    expect(savedEvent.status).toEqual('awaiting_confirmation');
    expect(savedEvent.agent).toEqual('calendar_agent');
    expect(savedEvent.action).toEqual('create_meeting');
  });

  it('should return null for non-existent agent event', async () => {
    const nonExistentId = '00000000-0000-0000-0000-000000000000';
    
    const updateInput: UpdateAgentEventInput = {
      id: nonExistentId,
      status: 'executed'
    };

    const result = await updateAgentEvent(updateInput);

    expect(result).toBeNull();
  });

  it('should return null when no fields are provided for update', async () => {
    // Create prerequisite data
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    const agentEventId = await createTestAgentEvent(workspaceId);

    // Test input with only ID (no update fields)
    const updateInput: UpdateAgentEventInput = {
      id: agentEventId
    };

    const result = await updateAgentEvent(updateInput);

    expect(result).toBeNull();
  });

  it('should handle error status update correctly', async () => {
    // Create prerequisite data
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    const agentEventId = await createTestAgentEvent(workspaceId);

    // Test input
    const updateInput: UpdateAgentEventInput = {
      id: agentEventId,
      output: { error: 'Failed to create meeting', code: 'CALENDAR_ERROR' },
      status: 'error'
    };

    // Update the agent event
    const result = await updateAgentEvent(updateInput);

    // Verify the result
    expect(result).toBeTruthy();
    expect(result!.id).toEqual(agentEventId);
    expect(result!.output).toEqual({ error: 'Failed to create meeting', code: 'CALENDAR_ERROR' });
    expect(result!.status).toEqual('error');
    expect(result!.agent).toEqual('calendar_agent');
  });

  it('should handle complex JSON output correctly', async () => {
    // Create prerequisite data
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    const agentEventId = await createTestAgentEvent(workspaceId);

    // Test input with complex nested JSON
    const complexOutput = {
      results: [
        { id: 1, name: 'Item 1', metadata: { type: 'A', active: true } },
        { id: 2, name: 'Item 2', metadata: { type: 'B', active: false } }
      ],
      summary: {
        total: 2,
        processed: new Date().toISOString(),
        flags: ['success', 'complete']
      }
    };

    const updateInput: UpdateAgentEventInput = {
      id: agentEventId,
      output: complexOutput,
      status: 'executed'
    };

    // Update the agent event
    const result = await updateAgentEvent(updateInput);

    // Verify the result
    expect(result).toBeTruthy();
    expect(result!.output).toEqual(complexOutput);
    expect(result!.status).toEqual('executed');

    // Verify it's saved correctly in database
    const savedEvents = await db.select()
      .from(agentEventsTable)
      .where(eq(agentEventsTable.id, agentEventId))
      .execute();

    expect(savedEvents[0].output).toEqual(complexOutput);
  });
});