import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable } from '../db/schema';
import { getUserWorkspaces } from '../handlers/get_workspaces';
import { type CreateUserInput, type CreateWorkspaceInput } from '../schema';

// Test user data
const testUser1: CreateUserInput = {
  email: 'user1@example.com',
  display_name: 'Test User 1',
  timezone: 'UTC',
  llm_provider: 'openai',
  llm_model: 'gpt-4'
};

const testUser2: CreateUserInput = {
  email: 'user2@example.com', 
  display_name: 'Test User 2',
  timezone: 'UTC',
  llm_provider: 'anthropic',
  llm_model: 'claude-3'
};

describe('getUserWorkspaces', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return empty array when user has no workspaces', async () => {
    // Create a user with no workspaces
    const userResult = await db.insert(usersTable)
      .values(testUser1)
      .returning()
      .execute();

    const userId = userResult[0].id;

    const workspaces = await getUserWorkspaces(userId);

    expect(workspaces).toEqual([]);
  });

  it('should return workspaces owned by the user', async () => {
    // Create user
    const userResult = await db.insert(usersTable)
      .values(testUser1)
      .returning()
      .execute();

    const userId = userResult[0].id;

    // Create workspaces owned by this user
    const workspace1Input: CreateWorkspaceInput = {
      owner_id: userId,
      name: 'My First Workspace',
      settings: { theme: 'dark' }
    };

    const workspace2Input: CreateWorkspaceInput = {
      owner_id: userId,
      name: 'My Second Workspace',
      settings: { theme: 'light', notifications: true }
    };

    await db.insert(workspacesTable)
      .values([workspace1Input, workspace2Input])
      .execute();

    const workspaces = await getUserWorkspaces(userId);

    expect(workspaces).toHaveLength(2);
    
    // Check workspace details
    const workspaceNames = workspaces.map(w => w.name).sort();
    expect(workspaceNames).toEqual(['My First Workspace', 'My Second Workspace']);

    // Verify all workspaces belong to the user
    workspaces.forEach(workspace => {
      expect(workspace.owner_id).toEqual(userId);
      expect(workspace.id).toBeDefined();
      expect(workspace.created_at).toBeInstanceOf(Date);
      expect(workspace.settings).toBeDefined();
    });

    // Check specific settings
    const firstWorkspace = workspaces.find(w => w.name === 'My First Workspace');
    const secondWorkspace = workspaces.find(w => w.name === 'My Second Workspace');

    expect(firstWorkspace?.settings).toEqual({ theme: 'dark' });
    expect(secondWorkspace?.settings).toEqual({ theme: 'light', notifications: true });
  });

  it('should only return workspaces owned by the specified user', async () => {
    // Create two users
    const user1Result = await db.insert(usersTable)
      .values(testUser1)
      .returning()
      .execute();

    const user2Result = await db.insert(usersTable)
      .values(testUser2)
      .returning()
      .execute();

    const user1Id = user1Result[0].id;
    const user2Id = user2Result[0].id;

    // Create workspaces for each user
    const user1Workspace: CreateWorkspaceInput = {
      owner_id: user1Id,
      name: 'User 1 Workspace'
    };

    const user2Workspace: CreateWorkspaceInput = {
      owner_id: user2Id,
      name: 'User 2 Workspace'
    };

    await db.insert(workspacesTable)
      .values([user1Workspace, user2Workspace])
      .execute();

    // Get workspaces for user1
    const user1Workspaces = await getUserWorkspaces(user1Id);
    
    expect(user1Workspaces).toHaveLength(1);
    expect(user1Workspaces[0].name).toEqual('User 1 Workspace');
    expect(user1Workspaces[0].owner_id).toEqual(user1Id);

    // Get workspaces for user2
    const user2Workspaces = await getUserWorkspaces(user2Id);
    
    expect(user2Workspaces).toHaveLength(1);
    expect(user2Workspaces[0].name).toEqual('User 2 Workspace');
    expect(user2Workspaces[0].owner_id).toEqual(user2Id);
  });

  it('should return workspaces with default settings when not provided', async () => {
    // Create user
    const userResult = await db.insert(usersTable)
      .values(testUser1)
      .returning()
      .execute();

    const userId = userResult[0].id;

    // Create workspace without explicit settings (should get default {})
    const workspaceInput: CreateWorkspaceInput = {
      owner_id: userId,
      name: 'Default Settings Workspace'
    };

    await db.insert(workspacesTable)
      .values(workspaceInput)
      .execute();

    const workspaces = await getUserWorkspaces(userId);

    expect(workspaces).toHaveLength(1);
    expect(workspaces[0].settings).toEqual({});
  });

  it('should return empty array for non-existent user', async () => {
    // Use a random UUID that doesn't exist in the database
    const nonExistentUserId = '550e8400-e29b-41d4-a716-446655440000';

    const workspaces = await getUserWorkspaces(nonExistentUserId);

    expect(workspaces).toEqual([]);
  });
});