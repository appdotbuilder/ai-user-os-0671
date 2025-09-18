import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, tasksTable } from '../db/schema';
import { type GetTasksQuery, type CreateUserInput, type CreateWorkspaceInput } from '../schema';
import { getTasks } from '../handlers/get_tasks';
import { eq } from 'drizzle-orm';

describe('getTasks', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  let testUserId: string;
  let testUser2Id: string;
  let testWorkspaceId: string;
  let testTaskIds: string[] = [];

  beforeEach(async () => {
    // Create test users
    const user1Result = await db.insert(usersTable)
      .values({
        email: 'user1@test.com',
        display_name: 'Test User 1',
        timezone: 'UTC',
        llm_provider: 'openai',
        llm_model: 'gpt-4'
      })
      .returning()
      .execute();
    testUserId = user1Result[0].id;

    const user2Result = await db.insert(usersTable)
      .values({
        email: 'user2@test.com',
        display_name: 'Test User 2',
        timezone: 'UTC',
        llm_provider: 'openai',
        llm_model: 'gpt-4'
      })
      .returning()
      .execute();
    testUser2Id = user2Result[0].id;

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

    // Create test tasks with different properties
    const taskResults = await db.insert(tasksTable)
      .values([
        {
          workspace_id: testWorkspaceId,
          title: 'High Priority Todo Task',
          description: 'Important task to do',
          status: 'todo',
          priority: 'high',
          assignee_id: testUserId,
          due_at: new Date('2024-12-31')
        },
        {
          workspace_id: testWorkspaceId,
          title: 'Medium Priority Doing Task',
          description: 'Task in progress',
          status: 'doing',
          priority: 'med',
          assignee_id: testUserId,
          due_at: null
        },
        {
          workspace_id: testWorkspaceId,
          title: 'Low Priority Done Task',
          description: 'Completed task',
          status: 'done',
          priority: 'low',
          assignee_id: testUser2Id,
          due_at: new Date('2024-11-30')
        },
        {
          workspace_id: testWorkspaceId,
          title: 'Another High Priority Task',
          description: 'Another important task',
          status: 'todo',
          priority: 'high',
          assignee_id: testUser2Id,
          due_at: null
        }
      ])
      .returning()
      .execute();
    testTaskIds = taskResults.map(task => task.id);
  });

  it('should get all tasks for a workspace', async () => {
    const query: GetTasksQuery = {
      workspace_id: testWorkspaceId
    };

    const result = await getTasks(query);

    expect(result).toHaveLength(4);
    expect(result.every(task => task.workspace_id === testWorkspaceId)).toBe(true);

    // Verify all expected fields are present
    result.forEach(task => {
      expect(task.id).toBeDefined();
      expect(task.title).toBeDefined();
      expect(task.status).toBeDefined();
      expect(task.priority).toBeDefined();
      expect(task.assignee_id).toBeDefined();
      expect(task.created_at).toBeInstanceOf(Date);
      expect(task.updated_at).toBeInstanceOf(Date);
    });
  });

  it('should filter tasks by status', async () => {
    const query: GetTasksQuery = {
      workspace_id: testWorkspaceId,
      status: 'todo'
    };

    const result = await getTasks(query);

    expect(result).toHaveLength(2);
    expect(result.every(task => task.status === 'todo')).toBe(true);
    expect(result.every(task => task.workspace_id === testWorkspaceId)).toBe(true);
  });

  it('should filter tasks by assignee', async () => {
    const query: GetTasksQuery = {
      workspace_id: testWorkspaceId,
      assignee_id: testUserId
    };

    const result = await getTasks(query);

    expect(result).toHaveLength(2);
    expect(result.every(task => task.assignee_id === testUserId)).toBe(true);
    expect(result.every(task => task.workspace_id === testWorkspaceId)).toBe(true);
  });

  it('should filter tasks by priority', async () => {
    const query: GetTasksQuery = {
      workspace_id: testWorkspaceId,
      priority: 'high'
    };

    const result = await getTasks(query);

    expect(result).toHaveLength(2);
    expect(result.every(task => task.priority === 'high')).toBe(true);
    expect(result.every(task => task.workspace_id === testWorkspaceId)).toBe(true);
  });

  it('should filter tasks by multiple criteria', async () => {
    const query: GetTasksQuery = {
      workspace_id: testWorkspaceId,
      status: 'todo',
      priority: 'high',
      assignee_id: testUserId
    };

    const result = await getTasks(query);

    expect(result).toHaveLength(1);
    expect(result[0].status).toBe('todo');
    expect(result[0].priority).toBe('high');
    expect(result[0].assignee_id).toBe(testUserId);
    expect(result[0].title).toBe('High Priority Todo Task');
  });

  it('should return empty array when no tasks match filters', async () => {
    const query: GetTasksQuery = {
      workspace_id: testWorkspaceId,
      status: 'done',
      priority: 'high'
    };

    const result = await getTasks(query);

    expect(result).toHaveLength(0);
  });

  it('should return empty array for non-existent workspace', async () => {
    const query: GetTasksQuery = {
      workspace_id: '00000000-0000-0000-0000-000000000000'
    };

    const result = await getTasks(query);

    expect(result).toHaveLength(0);
  });

  it('should handle different task statuses correctly', async () => {
    // Test each status individually
    const statuses: Array<'todo' | 'doing' | 'done'> = ['todo', 'doing', 'done'];
    
    for (const status of statuses) {
      const query: GetTasksQuery = {
        workspace_id: testWorkspaceId,
        status: status
      };

      const result = await getTasks(query);
      
      expect(result.length).toBeGreaterThanOrEqual(1);
      expect(result.every(task => task.status === status)).toBe(true);
    }
  });

  it('should handle different task priorities correctly', async () => {
    // Test each priority individually
    const priorities: Array<'low' | 'med' | 'high'> = ['low', 'med', 'high'];
    
    for (const priority of priorities) {
      const query: GetTasksQuery = {
        workspace_id: testWorkspaceId,
        priority: priority
      };

      const result = await getTasks(query);
      
      expect(result.length).toBeGreaterThanOrEqual(1);
      expect(result.every(task => task.priority === priority)).toBe(true);
    }
  });

  it('should verify task data integrity', async () => {
    const query: GetTasksQuery = {
      workspace_id: testWorkspaceId
    };

    const result = await getTasks(query);

    // Verify specific task data matches what we inserted
    const highPriorityTask = result.find(task => task.title === 'High Priority Todo Task');
    expect(highPriorityTask).toBeDefined();
    expect(highPriorityTask!.description).toBe('Important task to do');
    expect(highPriorityTask!.status).toBe('todo');
    expect(highPriorityTask!.priority).toBe('high');
    expect(highPriorityTask!.assignee_id).toBe(testUserId);
    expect(highPriorityTask!.due_at).toEqual(new Date('2024-12-31'));

    const mediumPriorityTask = result.find(task => task.title === 'Medium Priority Doing Task');
    expect(mediumPriorityTask).toBeDefined();
    expect(mediumPriorityTask!.due_at).toBeNull();
  });
});