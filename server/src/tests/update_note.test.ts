import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, notesTable } from '../db/schema';
import { type UpdateNoteInput } from '../schema';
import { updateNote } from '../handlers/update_note';
import { eq } from 'drizzle-orm';

// Test users and workspace
const testUser = {
  email: 'test@example.com',
  display_name: 'Test User',
  timezone: 'UTC',
  llm_provider: 'openai' as const,
  llm_model: 'gpt-4'
};

const testWorkspace = {
  name: 'Test Workspace',
  settings: { theme: 'dark' }
};

// Test note data
const testNote = {
  title: 'Original Note',
  source: 'manual' as const,
  content_md: '# Original Content\n\nThis is the original content.',
  transcript_text: null,
  summary_text: null,
  entities: { decisions: [], risks: [] }
};

describe('updateNote', () => {
  let userId: string;
  let workspaceId: string;
  let noteId: string;

  beforeEach(async () => {
    await createDB();

    // Create test user
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    userId = userResult[0].id;

    // Create test workspace
    const workspaceResult = await db.insert(workspacesTable)
      .values({
        ...testWorkspace,
        owner_id: userId
      })
      .returning()
      .execute();
    workspaceId = workspaceResult[0].id;

    // Create test note
    const noteResult = await db.insert(notesTable)
      .values({
        ...testNote,
        workspace_id: workspaceId,
        created_by: userId
      })
      .returning()
      .execute();
    noteId = noteResult[0].id;
  });

  afterEach(resetDB);

  it('should update note title', async () => {
    const updateInput: UpdateNoteInput = {
      id: noteId,
      title: 'Updated Note Title'
    };

    const result = await updateNote(updateInput);

    expect(result).not.toBeNull();
    expect(result!.title).toEqual('Updated Note Title');
    expect(result!.content_md).toEqual(testNote.content_md); // Should remain unchanged
    expect(result!.updated_at).toBeInstanceOf(Date);
  });

  it('should update note content', async () => {
    const newContent = '# Updated Content\n\nThis is updated markdown content.';
    const updateInput: UpdateNoteInput = {
      id: noteId,
      content_md: newContent
    };

    const result = await updateNote(updateInput);

    expect(result).not.toBeNull();
    expect(result!.content_md).toEqual(newContent);
    expect(result!.title).toEqual(testNote.title); // Should remain unchanged
  });

  it('should update transcript text', async () => {
    const transcriptText = 'This is the transcribed text from audio.';
    const updateInput: UpdateNoteInput = {
      id: noteId,
      transcript_text: transcriptText
    };

    const result = await updateNote(updateInput);

    expect(result).not.toBeNull();
    expect(result!.transcript_text).toEqual(transcriptText);
    expect(result!.title).toEqual(testNote.title); // Should remain unchanged
  });

  it('should update summary text', async () => {
    const summaryText = 'This is a summary of the note content.';
    const updateInput: UpdateNoteInput = {
      id: noteId,
      summary_text: summaryText
    };

    const result = await updateNote(updateInput);

    expect(result).not.toBeNull();
    expect(result!.summary_text).toEqual(summaryText);
  });

  it('should update entities', async () => {
    const newEntities = {
      decisions: ['Decision 1', 'Decision 2'],
      risks: ['Risk A'],
      people: ['John Doe', 'Jane Smith'],
      dates: ['2024-01-15']
    };
    const updateInput: UpdateNoteInput = {
      id: noteId,
      entities: newEntities
    };

    const result = await updateNote(updateInput);

    expect(result).not.toBeNull();
    expect(result!.entities).toEqual(newEntities);
  });

  it('should update multiple fields at once', async () => {
    const updateInput: UpdateNoteInput = {
      id: noteId,
      title: 'Multi-Update Title',
      content_md: '# Multi-Update\n\nUpdated content.',
      summary_text: 'Updated summary',
      entities: { decisions: ['New Decision'] }
    };

    const result = await updateNote(updateInput);

    expect(result).not.toBeNull();
    expect(result!.title).toEqual('Multi-Update Title');
    expect(result!.content_md).toEqual('# Multi-Update\n\nUpdated content.');
    expect(result!.summary_text).toEqual('Updated summary');
    expect(result!.entities).toEqual({ decisions: ['New Decision'] });
    expect(result!.updated_at).toBeInstanceOf(Date);
  });

  it('should set transcript_text to null when explicitly provided', async () => {
    // First set a transcript
    await updateNote({
      id: noteId,
      transcript_text: 'Some transcript'
    });

    // Now set it to null
    const updateInput: UpdateNoteInput = {
      id: noteId,
      transcript_text: null
    };

    const result = await updateNote(updateInput);

    expect(result).not.toBeNull();
    expect(result!.transcript_text).toBeNull();
  });

  it('should return null for non-existent note', async () => {
    const nonExistentId = '550e8400-e29b-41d4-a716-446655440000';
    const updateInput: UpdateNoteInput = {
      id: nonExistentId,
      title: 'Should not work'
    };

    const result = await updateNote(updateInput);

    expect(result).toBeNull();
  });

  it('should save changes to database', async () => {
    const updateInput: UpdateNoteInput = {
      id: noteId,
      title: 'Database Update Test',
      content_md: '# Database Test\n\nThis should persist.'
    };

    await updateNote(updateInput);

    // Verify changes were persisted
    const notes = await db.select()
      .from(notesTable)
      .where(eq(notesTable.id, noteId))
      .execute();

    expect(notes).toHaveLength(1);
    expect(notes[0].title).toEqual('Database Update Test');
    expect(notes[0].content_md).toEqual('# Database Test\n\nThis should persist.');
    expect(notes[0].updated_at).toBeInstanceOf(Date);
  });

  it('should update updated_at timestamp', async () => {
    const originalNote = await db.select()
      .from(notesTable)
      .where(eq(notesTable.id, noteId))
      .execute();
    
    const originalUpdatedAt = originalNote[0].updated_at;

    // Wait a small amount to ensure timestamp difference
    await new Promise(resolve => setTimeout(resolve, 10));

    const updateInput: UpdateNoteInput = {
      id: noteId,
      title: 'Timestamp Test'
    };

    const result = await updateNote(updateInput);

    expect(result).not.toBeNull();
    expect(result!.updated_at).toBeInstanceOf(Date);
    expect(result!.updated_at.getTime()).toBeGreaterThan(originalUpdatedAt.getTime());
  });
});