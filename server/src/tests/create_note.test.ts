import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, notesTable } from '../db/schema';
import { type CreateNoteInput } from '../schema';
import { createNote } from '../handlers/create_note';
import { eq } from 'drizzle-orm';

describe('createNote', () => {
  let testUser: any;
  let testWorkspace: any;

  beforeEach(async () => {
    await createDB();
    
    // Create prerequisite user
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

    // Create prerequisite workspace
    const workspaceResult = await db.insert(workspacesTable)
      .values({
        owner_id: testUser.id,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();
    testWorkspace = workspaceResult[0];
  });

  afterEach(resetDB);

  it('should create a manual note with minimal fields', async () => {
    const testInput: CreateNoteInput = {
      workspace_id: testWorkspace.id,
      title: 'Test Manual Note',
      source: 'manual',
      content_md: '# Test Note\n\nThis is a test note.',
      created_by: testUser.id
    };

    const result = await createNote(testInput);

    // Verify basic fields
    expect(result.id).toBeDefined();
    expect(result.workspace_id).toEqual(testWorkspace.id);
    expect(result.title).toEqual('Test Manual Note');
    expect(result.source).toEqual('manual');
    expect(result.content_md).toEqual('# Test Note\n\nThis is a test note.');
    expect(result.created_by).toEqual(testUser.id);
    expect(result.created_at).toBeInstanceOf(Date);
    expect(result.updated_at).toBeInstanceOf(Date);
    
    // Verify optional fields are null/default
    expect(result.transcript_text).toBeNull();
    expect(result.summary_text).toBeNull();
    expect(result.entities).toEqual({});
  });

  it('should create a meeting note with all fields', async () => {
    const testInput: CreateNoteInput = {
      workspace_id: testWorkspace.id,
      title: 'Weekly Standup Meeting',
      source: 'meeting',
      content_md: '# Weekly Standup\n\n## Attendees\n- John\n- Jane',
      transcript_text: 'John: Good morning everyone. Jane: Hi John, ready for standup?',
      summary_text: 'Team discussed current sprint progress and blockers.',
      entities: {
        decisions: ['Decided to push feature X to next sprint'],
        risks: ['Potential delay in API integration'],
        people: ['John', 'Jane'],
        dates: ['2024-01-15']
      },
      created_by: testUser.id
    };

    const result = await createNote(testInput);

    // Verify all fields are set correctly
    expect(result.id).toBeDefined();
    expect(result.workspace_id).toEqual(testWorkspace.id);
    expect(result.title).toEqual('Weekly Standup Meeting');
    expect(result.source).toEqual('meeting');
    expect(result.content_md).toEqual('# Weekly Standup\n\n## Attendees\n- John\n- Jane');
    expect(result.transcript_text).toEqual('John: Good morning everyone. Jane: Hi John, ready for standup?');
    expect(result.summary_text).toEqual('Team discussed current sprint progress and blockers.');
    expect(result.entities).toEqual({
      decisions: ['Decided to push feature X to next sprint'],
      risks: ['Potential delay in API integration'],
      people: ['John', 'Jane'],
      dates: ['2024-01-15']
    });
    expect(result.created_by).toEqual(testUser.id);
    expect(result.created_at).toBeInstanceOf(Date);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should create an imported note', async () => {
    const testInput: CreateNoteInput = {
      workspace_id: testWorkspace.id,
      title: 'Imported Research Notes',
      source: 'import',
      content_md: '# Research Findings\n\nImported from external system.',
      entities: {
        tags: ['research', 'external'],
        priority: 'high'
      },
      created_by: testUser.id
    };

    const result = await createNote(testInput);

    expect(result.source).toEqual('import');
    expect(result.title).toEqual('Imported Research Notes');
    expect(result.entities).toEqual({
      tags: ['research', 'external'],
      priority: 'high'
    });
  });

  it('should save note to database', async () => {
    const testInput: CreateNoteInput = {
      workspace_id: testWorkspace.id,
      title: 'Database Test Note',
      source: 'manual',
      content_md: 'Testing database persistence.',
      created_by: testUser.id
    };

    const result = await createNote(testInput);

    // Query database to verify note was saved
    const savedNotes = await db.select()
      .from(notesTable)
      .where(eq(notesTable.id, result.id))
      .execute();

    expect(savedNotes).toHaveLength(1);
    const savedNote = savedNotes[0];
    expect(savedNote.title).toEqual('Database Test Note');
    expect(savedNote.source).toEqual('manual');
    expect(savedNote.content_md).toEqual('Testing database persistence.');
    expect(savedNote.workspace_id).toEqual(testWorkspace.id);
    expect(savedNote.created_by).toEqual(testUser.id);
    expect(savedNote.created_at).toBeInstanceOf(Date);
    expect(savedNote.updated_at).toBeInstanceOf(Date);
  });

  it('should handle empty entities object', async () => {
    const testInput: CreateNoteInput = {
      workspace_id: testWorkspace.id,
      title: 'Empty Entities Note',
      source: 'manual',
      content_md: 'Note with empty entities.',
      entities: {},
      created_by: testUser.id
    };

    const result = await createNote(testInput);

    expect(result.entities).toEqual({});
  });

  it('should handle null optional fields', async () => {
    const testInput: CreateNoteInput = {
      workspace_id: testWorkspace.id,
      title: 'Null Fields Note',
      source: 'manual',
      content_md: 'Note with explicit null fields.',
      transcript_text: null,
      summary_text: null,
      created_by: testUser.id
    };

    const result = await createNote(testInput);

    expect(result.transcript_text).toBeNull();
    expect(result.summary_text).toBeNull();
  });

  it('should fail with invalid workspace_id', async () => {
    const testInput: CreateNoteInput = {
      workspace_id: '00000000-0000-0000-0000-000000000000', // Non-existent workspace
      title: 'Invalid Workspace Note',
      source: 'manual',
      content_md: 'This should fail.',
      created_by: testUser.id
    };

    await expect(createNote(testInput)).rejects.toThrow(/violates foreign key constraint/i);
  });

  it('should fail with invalid created_by user', async () => {
    const testInput: CreateNoteInput = {
      workspace_id: testWorkspace.id,
      title: 'Invalid User Note',
      source: 'manual',
      content_md: 'This should fail.',
      created_by: '00000000-0000-0000-0000-000000000000' // Non-existent user
    };

    await expect(createNote(testInput)).rejects.toThrow(/violates foreign key constraint/i);
  });
});