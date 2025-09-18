import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { tasksTable, usersTable, workspacesTable, notesTable } from '../db/schema';
import { type CreateTaskInput } from '../schema';
import { createTask } from '../handlers/create_task';
import { eq } from 'drizzle-orm';

describe('createTask', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  // Test data setup
  let testUserId: string;
  let testWorkspaceId: string;
  let testNoteId: string;

  const setupTestData = async () => {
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

    // Create test note
    const noteResult = await db.insert(notesTable)
      .values({
        workspace_id: testWorkspaceId,
        title: 'Test Note',
        source: 'manual',
        content_md: 'Test note content',
        entities: {},
        created_by: testUserId
      })
      .returning()
      .execute();
    testNoteId = noteResult[0].id;
  };

  it('should create a task with required fields only', async () => {
    await setupTestData();

    const testInput: CreateTaskInput = {
      workspace_id: testWorkspaceId,
      title: 'Test Task',
      priority: 'high',
      assignee_id: testUserId
    };

    const result = await createTask(testInput);

    // Basic field validation
    expect(result.title).toEqual('Test Task');
    expect(result.workspace_id).toEqual(testWorkspaceId);
    expect(result.priority).toEqual('high');
    expect(result.assignee_id).toEqual(testUserId);
    expect(result.status).toEqual('todo'); // Default status
    expect(result.description).toBeNull();
    expect(result.due_at).toBeNull();
    expect(result.linked_note_id).toBeNull();
    expect(result.id).toBeDefined();
    expect(result.created_at).toBeInstanceOf(Date);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should create a task with all optional fields', async () => {
    await setupTestData();

    const dueDate = new Date('2024-12-31T10:00:00Z');
    const testInput: CreateTaskInput = {
      workspace_id: testWorkspaceId,
      title: 'Complete Task',
      description: 'A task with all fields populated',
      status: 'doing',
      priority: 'med',
      due_at: dueDate,
      assignee_id: testUserId,
      linked_note_id: testNoteId
    };

    const result = await createTask(testInput);

    // Validate all fields
    expect(result.title).toEqual('Complete Task');
    expect(result.description).toEqual('A task with all fields populated');
    expect(result.status).toEqual('doing');
    expect(result.priority).toEqual('med');
    expect(result.due_at).toEqual(dueDate);
    expect(result.assignee_id).toEqual(testUserId);
    expect(result.linked_note_id).toEqual(testNoteId);
    expect(result.workspace_id).toEqual(testWorkspaceId);
    expect(result.id).toBeDefined();
    expect(result.created_at).toBeInstanceOf(Date);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should save task to database', async () => {
    await setupTestData();

    const testInput: CreateTaskInput = {
      workspace_id: testWorkspaceId,
      title: 'Database Task',
      priority: 'low',
      assignee_id: testUserId
    };

    const result = await createTask(testInput);

    // Query database to verify task was saved
    const tasks = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, result.id))
      .execute();

    expect(tasks).toHaveLength(1);
    expect(tasks[0].title).toEqual('Database Task');
    expect(tasks[0].priority).toEqual('low');
    expect(tasks[0].status).toEqual('todo');
    expect(tasks[0].workspace_id).toEqual(testWorkspaceId);
    expect(tasks[0].assignee_id).toEqual(testUserId);
    expect(tasks[0].created_at).toBeInstanceOf(Date);
    expect(tasks[0].updated_at).toBeInstanceOf(Date);
  });

  it('should handle null description correctly', async () => {
    await setupTestData();

    const testInput: CreateTaskInput = {
      workspace_id: testWorkspaceId,
      title: 'Task without description',
      description: null,
      priority: 'high',
      assignee_id: testUserId
    };

    const result = await createTask(testInput);

    expect(result.description).toBeNull();

    // Verify in database
    const tasks = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, result.id))
      .execute();

    expect(tasks[0].description).toBeNull();
  });

  it('should handle null due_at correctly', async () => {
    await setupTestData();

    const testInput: CreateTaskInput = {
      workspace_id: testWorkspaceId,
      title: 'Task without due date',
      due_at: null,
      priority: 'med',
      assignee_id: testUserId
    };

    const result = await createTask(testInput);

    expect(result.due_at).toBeNull();

    // Verify in database
    const tasks = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, result.id))
      .execute();

    expect(tasks[0].due_at).toBeNull();
  });

  it('should handle null linked_note_id correctly', async () => {
    await setupTestData();

    const testInput: CreateTaskInput = {
      workspace_id: testWorkspaceId,
      title: 'Task without linked note',
      linked_note_id: null,
      priority: 'low',
      assignee_id: testUserId
    };

    const result = await createTask(testInput);

    expect(result.linked_note_id).toBeNull();

    // Verify in database
    const tasks = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, result.id))
      .execute();

    expect(tasks[0].linked_note_id).toBeNull();
  });

  it('should throw error when workspace does not exist', async () => {
    await setupTestData();

    const nonExistentWorkspaceId = crypto.randomUUID();
    const testInput: CreateTaskInput = {
      workspace_id: nonExistentWorkspaceId,
      title: 'Task with invalid workspace',
      priority: 'high',
      assignee_id: testUserId
    };

    await expect(createTask(testInput)).rejects.toThrow(/violates foreign key constraint/i);
  });

  it('should throw error when assignee does not exist', async () => {
    await setupTestData();

    const nonExistentUserId = crypto.randomUUID();
    const testInput: CreateTaskInput = {
      workspace_id: testWorkspaceId,
      title: 'Task with invalid assignee',
      priority: 'high',
      assignee_id: nonExistentUserId
    };

    await expect(createTask(testInput)).rejects.toThrow(/violates foreign key constraint/i);
  });

  it('should throw error when linked note does not exist', async () => {
    await setupTestData();

    const nonExistentNoteId = crypto.randomUUID();
    const testInput: CreateTaskInput = {
      workspace_id: testWorkspaceId,
      title: 'Task with invalid note link',
      priority: 'high',
      assignee_id: testUserId,
      linked_note_id: nonExistentNoteId
    };

    await expect(createTask(testInput)).rejects.toThrow(/violates foreign key constraint/i);
  });

  it('should create multiple tasks in the same workspace', async () => {
    await setupTestData();

    const testInput1: CreateTaskInput = {
      workspace_id: testWorkspaceId,
      title: 'First Task',
      priority: 'high',
      assignee_id: testUserId
    };

    const testInput2: CreateTaskInput = {
      workspace_id: testWorkspaceId,
      title: 'Second Task',
      priority: 'med',
      assignee_id: testUserId
    };

    const result1 = await createTask(testInput1);
    const result2 = await createTask(testInput2);

    // Ensure they have different IDs
    expect(result1.id).not.toEqual(result2.id);

    // Verify both exist in database
    const tasks = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.workspace_id, testWorkspaceId))
      .execute();

    expect(tasks).toHaveLength(2);
    const titles = tasks.map(task => task.title);
    expect(titles).toContain('First Task');
    expect(titles).toContain('Second Task');
  });
});