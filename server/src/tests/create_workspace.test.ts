import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { workspacesTable, usersTable } from '../db/schema';
import { type CreateWorkspaceInput } from '../schema';
import { createWorkspace } from '../handlers/create_workspace';
import { eq } from 'drizzle-orm';

describe('createWorkspace', () => {
  let testUserId: string;

  beforeEach(async () => {
    await createDB();
    
    // Create a test user first (required for foreign key constraint)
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
  });

  afterEach(resetDB);

  it('should create a workspace with minimal input', async () => {
    const testInput: CreateWorkspaceInput = {
      owner_id: testUserId,
      name: 'Test Workspace'
    };

    const result = await createWorkspace(testInput);

    // Basic field validation
    expect(result.owner_id).toEqual(testUserId);
    expect(result.name).toEqual('Test Workspace');
    expect(result.settings).toEqual({});
    expect(result.id).toBeDefined();
    expect(typeof result.id).toBe('string');
    expect(result.created_at).toBeInstanceOf(Date);
  });

  it('should create a workspace with custom settings', async () => {
    const customSettings = {
      theme: 'dark',
      notifications: true,
      defaultView: 'kanban'
    };

    const testInput: CreateWorkspaceInput = {
      owner_id: testUserId,
      name: 'Custom Workspace',
      settings: customSettings
    };

    const result = await createWorkspace(testInput);

    // Validate custom settings
    expect(result.name).toEqual('Custom Workspace');
    expect(result.settings).toEqual(customSettings);
    expect(result.settings['theme']).toEqual('dark');
    expect(result.settings['notifications']).toBe(true);
    expect(result.settings['defaultView']).toEqual('kanban');
  });

  it('should save workspace to database correctly', async () => {
    const testInput: CreateWorkspaceInput = {
      owner_id: testUserId,
      name: 'Database Test Workspace',
      settings: { feature: 'enabled' }
    };

    const result = await createWorkspace(testInput);

    // Query database directly to verify persistence
    const workspaces = await db.select()
      .from(workspacesTable)
      .where(eq(workspacesTable.id, result.id))
      .execute();

    expect(workspaces).toHaveLength(1);
    const savedWorkspace = workspaces[0];
    expect(savedWorkspace.owner_id).toEqual(testUserId);
    expect(savedWorkspace.name).toEqual('Database Test Workspace');
    expect(savedWorkspace.settings).toEqual({ feature: 'enabled' });
    expect(savedWorkspace.created_at).toBeInstanceOf(Date);
  });

  it('should handle empty settings object correctly', async () => {
    const testInput: CreateWorkspaceInput = {
      owner_id: testUserId,
      name: 'Empty Settings Workspace',
      settings: {}
    };

    const result = await createWorkspace(testInput);

    expect(result.settings).toEqual({});
    expect(typeof result.settings).toBe('object');
  });

  it('should throw error for invalid owner_id', async () => {
    const invalidUserId = 'invalid-uuid-format';
    
    const testInput: CreateWorkspaceInput = {
      owner_id: invalidUserId,
      name: 'Invalid Owner Workspace'
    };

    await expect(createWorkspace(testInput)).rejects.toThrow();
  });

  it('should throw error for non-existent owner_id', async () => {
    const nonExistentUserId = '550e8400-e29b-41d4-a716-446655440000';
    
    const testInput: CreateWorkspaceInput = {
      owner_id: nonExistentUserId,
      name: 'Non-existent Owner Workspace'
    };

    // Should fail due to foreign key constraint violation
    await expect(createWorkspace(testInput)).rejects.toThrow(/violates foreign key constraint/i);
  });

  it('should create multiple workspaces for same owner', async () => {
    const workspace1Input: CreateWorkspaceInput = {
      owner_id: testUserId,
      name: 'First Workspace',
      settings: { priority: 1 }
    };

    const workspace2Input: CreateWorkspaceInput = {
      owner_id: testUserId,
      name: 'Second Workspace',
      settings: { priority: 2 }
    };

    const result1 = await createWorkspace(workspace1Input);
    const result2 = await createWorkspace(workspace2Input);

    // Both workspaces should be created successfully
    expect(result1.id).not.toEqual(result2.id);
    expect(result1.owner_id).toEqual(testUserId);
    expect(result2.owner_id).toEqual(testUserId);
    expect(result1.name).toEqual('First Workspace');
    expect(result2.name).toEqual('Second Workspace');

    // Verify both exist in database
    const allWorkspaces = await db.select()
      .from(workspacesTable)
      .where(eq(workspacesTable.owner_id, testUserId))
      .execute();

    expect(allWorkspaces).toHaveLength(2);
  });
});