import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, tasksTable, notesTable } from '../db/schema';
import { type UpdateTaskInput } from '../schema';
import { updateTask } from '../handlers/update_task';
import { eq } from 'drizzle-orm';

describe('updateTask', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  let userId: string;
  let workspaceId: string;
  let taskId: string;
  let noteId: string;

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
    userId = userResult[0].id;

    // Create test workspace
    const workspaceResult = await db.insert(workspacesTable)
      .values({
        owner_id: userId,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();
    workspaceId = workspaceResult[0].id;

    // Create test note for linking
    const noteResult = await db.insert(notesTable)
      .values({
        workspace_id: workspaceId,
        title: 'Test Note',
        source: 'manual',
        content_md: 'Test content',
        created_by: userId
      })
      .returning()
      .execute();
    noteId = noteResult[0].id;

    // Create test task
    const taskResult = await db.insert(tasksTable)
      .values({
        workspace_id: workspaceId,
        title: 'Original Task',
        description: 'Original description',
        status: 'todo',
        priority: 'med',
        due_at: new Date('2024-12-31'),
        assignee_id: userId,
        linked_note_id: null
      })
      .returning()
      .execute();
    taskId = taskResult[0].id;
  });

  it('should update task title', async () => {
    const input: UpdateTaskInput = {
      id: taskId,
      title: 'Updated Task Title'
    };

    const result = await updateTask(input);

    expect(result).toBeDefined();
    expect(result!.title).toEqual('Updated Task Title');
    expect(result!.description).toEqual('Original description'); // Unchanged
    expect(result!.status).toEqual('todo'); // Unchanged
    expect(result!.updated_at).toBeInstanceOf(Date);
  });

  it('should update task status and priority', async () => {
    const input: UpdateTaskInput = {
      id: taskId,
      status: 'doing',
      priority: 'high'
    };

    const result = await updateTask(input);

    expect(result).toBeDefined();
    expect(result!.status).toEqual('doing');
    expect(result!.priority).toEqual('high');
    expect(result!.title).toEqual('Original Task'); // Unchanged
  });

  it('should update due date', async () => {
    const newDueDate = new Date('2025-01-15');
    const input: UpdateTaskInput = {
      id: taskId,
      due_at: newDueDate
    };

    const result = await updateTask(input);

    expect(result).toBeDefined();
    expect(result!.due_at).toEqual(newDueDate);
  });

  it('should update linked note', async () => {
    const input: UpdateTaskInput = {
      id: taskId,
      linked_note_id: noteId
    };

    const result = await updateTask(input);

    expect(result).toBeDefined();
    expect(result!.linked_note_id).toEqual(noteId);
  });

  it('should clear linked note when set to null', async () => {
    // First set a linked note
    await db.update(tasksTable)
      .set({ linked_note_id: noteId })
      .where(eq(tasksTable.id, taskId))
      .execute();

    const input: UpdateTaskInput = {
      id: taskId,
      linked_note_id: null
    };

    const result = await updateTask(input);

    expect(result).toBeDefined();
    expect(result!.linked_note_id).toBeNull();
  });

  it('should update multiple fields at once', async () => {
    const input: UpdateTaskInput = {
      id: taskId,
      title: 'Complete Updated Task',
      description: 'Updated description',
      status: 'done',
      priority: 'low',
      due_at: null
    };

    const result = await updateTask(input);

    expect(result).toBeDefined();
    expect(result!.title).toEqual('Complete Updated Task');
    expect(result!.description).toEqual('Updated description');
    expect(result!.status).toEqual('done');
    expect(result!.priority).toEqual('low');
    expect(result!.due_at).toBeNull();
  });

  it('should update task in database', async () => {
    const input: UpdateTaskInput = {
      id: taskId,
      title: 'Database Update Test',
      status: 'doing'
    };

    const result = await updateTask(input);
    expect(result).toBeDefined();

    // Verify the task was actually updated in the database
    const dbTask = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, taskId))
      .execute();

    expect(dbTask).toHaveLength(1);
    expect(dbTask[0].title).toEqual('Database Update Test');
    expect(dbTask[0].status).toEqual('doing');
  });

  it('should return null for non-existent task', async () => {
    const input: UpdateTaskInput = {
      id: '00000000-0000-0000-0000-000000000000', // Non-existent ID
      title: 'This should not work'
    };

    const result = await updateTask(input);

    expect(result).toBeNull();
  });

  it('should update updated_at timestamp', async () => {
    const originalTask = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, taskId))
      .execute();

    // Wait a bit to ensure timestamp difference
    await new Promise(resolve => setTimeout(resolve, 10));

    const input: UpdateTaskInput = {
      id: taskId,
      title: 'Timestamp Test'
    };

    const result = await updateTask(input);

    expect(result).toBeDefined();
    expect(result!.updated_at.getTime()).toBeGreaterThan(originalTask[0].updated_at.getTime());
  });

  it('should handle updating description to null', async () => {
    const input: UpdateTaskInput = {
      id: taskId,
      description: null
    };

    const result = await updateTask(input);

    expect(result).toBeDefined();
    expect(result!.description).toBeNull();
  });
});