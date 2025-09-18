import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, notesTable } from '../db/schema';
import { type FinaliseTranscriptInput } from '../schema';
import { finaliseTranscript } from '../handlers/finalise_transcript';
import { eq } from 'drizzle-orm';

// Test data setup
const testUser = {
  email: 'test@example.com',
  display_name: 'Test User',
  timezone: 'UTC',
  llm_provider: 'openai' as const,
  llm_model: 'gpt-4'
};

const testWorkspace = {
  name: 'Test Workspace',
  settings: {}
};

const sampleTranscript = `
Meeting started at 9:00 AM with John Smith, Sarah Johnson, and Mike Davis present.
We discussed the quarterly budget and decided to increase marketing spend by 15%.
Sarah raised a concern about the risk of overspending in Q4.
John agreed to review the proposal by March 15, 2024.
We concluded that all departments should submit their reports by February 28, 2024.
There's a potential issue with the new software deployment.
The team determined that we need additional resources for the project.
Meeting adjourned at 10:30 AM.
`;

describe('finaliseTranscript', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should finalise transcript and extract summary and entities', async () => {
    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    const userId = userResult[0].id;

    const workspaceResult = await db.insert(workspacesTable)
      .values({
        ...testWorkspace,
        owner_id: userId
      })
      .returning()
      .execute();
    const workspaceId = workspaceResult[0].id;

    // Create a note with transcript text
    const noteResult = await db.insert(notesTable)
      .values({
        workspace_id: workspaceId,
        title: 'Test Meeting Note',
        source: 'meeting',
        content_md: '# Meeting Notes',
        transcript_text: sampleTranscript,
        created_by: userId
      })
      .returning()
      .execute();
    const noteId = noteResult[0].id;

    const input: FinaliseTranscriptInput = {
      note_id: noteId
    };

    // Execute the handler
    const result = await finaliseTranscript(input);

    // Verify basic note fields
    expect(result.id).toBe(noteId);
    expect(result.title).toBe('Test Meeting Note');
    expect(result.transcript_text).toBe(sampleTranscript);
    expect(result.updated_at).toBeInstanceOf(Date);

    // Verify summary was generated
    expect(result.summary_text).toBeDefined();
    expect(result.summary_text).not.toBe('');
    expect(typeof result.summary_text).toBe('string');

    // Verify entities were extracted
    expect(result.entities).toBeDefined();
    expect(typeof result.entities).toBe('object');
    expect(result.entities['decisions']).toBeDefined();
    expect(result.entities['risks']).toBeDefined();
    expect(result.entities['people']).toBeDefined();
    expect(result.entities['dates']).toBeDefined();

    // Verify entities are arrays
    expect(Array.isArray(result.entities['decisions'])).toBe(true);
    expect(Array.isArray(result.entities['risks'])).toBe(true);
    expect(Array.isArray(result.entities['people'])).toBe(true);
    expect(Array.isArray(result.entities['dates'])).toBe(true);

    // Verify some entities were actually extracted from the sample transcript
    expect(result.entities['decisions'].length).toBeGreaterThan(0);
    expect(result.entities['people'].length).toBeGreaterThan(0);
    expect(result.entities['people']).toContain('John');
    expect(result.entities['people']).toContain('Sarah');
    expect(result.entities['people']).toContain('Mike');
  });

  it('should save processed data to database', async () => {
    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    const userId = userResult[0].id;

    const workspaceResult = await db.insert(workspacesTable)
      .values({
        ...testWorkspace,
        owner_id: userId
      })
      .returning()
      .execute();
    const workspaceId = workspaceResult[0].id;

    // Create a note with transcript text
    const noteResult = await db.insert(notesTable)
      .values({
        workspace_id: workspaceId,
        title: 'Test Meeting Note',
        source: 'meeting',
        content_md: '# Meeting Notes',
        transcript_text: sampleTranscript,
        created_by: userId
      })
      .returning()
      .execute();
    const noteId = noteResult[0].id;

    const input: FinaliseTranscriptInput = {
      note_id: noteId
    };

    // Execute the handler
    await finaliseTranscript(input);

    // Verify data was saved to database
    const savedNotes = await db.select()
      .from(notesTable)
      .where(eq(notesTable.id, noteId))
      .execute();

    expect(savedNotes).toHaveLength(1);
    const savedNote = savedNotes[0];

    expect(savedNote.summary_text).toBeDefined();
    expect(savedNote.summary_text).not.toBe('');
    expect(savedNote.entities).toBeDefined();
    expect(typeof savedNote.entities).toBe('object');
    expect(savedNote.updated_at).toBeInstanceOf(Date);
  });

  it('should throw error when note does not exist', async () => {
    const input: FinaliseTranscriptInput = {
      note_id: '123e4567-e89b-12d3-a456-426614174000' // Non-existent UUID
    };

    await expect(finaliseTranscript(input)).rejects.toThrow(/Note with id .* not found/i);
  });

  it('should throw error when note has no transcript text', async () => {
    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    const userId = userResult[0].id;

    const workspaceResult = await db.insert(workspacesTable)
      .values({
        ...testWorkspace,
        owner_id: userId
      })
      .returning()
      .execute();
    const workspaceId = workspaceResult[0].id;

    // Create a note WITHOUT transcript text
    const noteResult = await db.insert(notesTable)
      .values({
        workspace_id: workspaceId,
        title: 'Test Meeting Note',
        source: 'manual',
        content_md: '# Meeting Notes',
        transcript_text: null, // No transcript
        created_by: userId
      })
      .returning()
      .execute();
    const noteId = noteResult[0].id;

    const input: FinaliseTranscriptInput = {
      note_id: noteId
    };

    await expect(finaliseTranscript(input)).rejects.toThrow(/Note has no transcript text to process/i);
  });

  it('should throw error when note has empty transcript text', async () => {
    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    const userId = userResult[0].id;

    const workspaceResult = await db.insert(workspacesTable)
      .values({
        ...testWorkspace,
        owner_id: userId
      })
      .returning()
      .execute();
    const workspaceId = workspaceResult[0].id;

    // Create a note with empty transcript text
    const noteResult = await db.insert(notesTable)
      .values({
        workspace_id: workspaceId,
        title: 'Test Meeting Note',
        source: 'meeting',
        content_md: '# Meeting Notes',
        transcript_text: '   ', // Empty/whitespace only transcript
        created_by: userId
      })
      .returning()
      .execute();
    const noteId = noteResult[0].id;

    const input: FinaliseTranscriptInput = {
      note_id: noteId
    };

    await expect(finaliseTranscript(input)).rejects.toThrow(/Note has no transcript text to process/i);
  });

  it('should handle transcript with minimal content', async () => {
    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    const userId = userResult[0].id;

    const workspaceResult = await db.insert(workspacesTable)
      .values({
        ...testWorkspace,
        owner_id: userId
      })
      .returning()
      .execute();
    const workspaceId = workspaceResult[0].id;

    // Create a note with minimal transcript
    const minimalTranscript = 'Brief meeting. Nothing major discussed.';
    const noteResult = await db.insert(notesTable)
      .values({
        workspace_id: workspaceId,
        title: 'Brief Meeting',
        source: 'meeting',
        content_md: '# Brief Meeting',
        transcript_text: minimalTranscript,
        created_by: userId
      })
      .returning()
      .execute();
    const noteId = noteResult[0].id;

    const input: FinaliseTranscriptInput = {
      note_id: noteId
    };

    // Execute the handler
    const result = await finaliseTranscript(input);

    // Should still generate summary and entities, even if empty
    expect(result.summary_text).toBeDefined();
    expect(typeof result.summary_text).toBe('string');
    expect(result.entities).toBeDefined();
    expect(Array.isArray(result.entities['decisions'])).toBe(true);
    expect(Array.isArray(result.entities['risks'])).toBe(true);
    expect(Array.isArray(result.entities['people'])).toBe(true);
    expect(Array.isArray(result.entities['dates'])).toBe(true);
  });

  it('should extract various entity types from rich transcript', async () => {
    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    const userId = userResult[0].id;

    const workspaceResult = await db.insert(workspacesTable)
      .values({
        ...testWorkspace,
        owner_id: userId
      })
      .returning()
      .execute();
    const workspaceId = workspaceResult[0].id;

    // Rich transcript with various entities
    const richTranscript = `
    Meeting on January 15, 2024 with Alice, Bob, Charlie, and Diana.
    We decided to launch the new product on 03/20/2024.
    Alice raised a concern about the budget risk.
    Bob agreed to handle the deployment by Feb 28, 2024.
    The team concluded that we need more testing.
    There's a potential issue with server capacity.
    Charlie determined that all bugs must be fixed by March 1st, 2024.
    Diana mentioned a risk of delayed delivery.
    We resolved to meet again on 2/15/2024.
    Final decision: proceed with Phase 1 immediately.
    `;

    const noteResult = await db.insert(notesTable)
      .values({
        workspace_id: workspaceId,
        title: 'Rich Meeting Note',
        source: 'meeting',
        content_md: '# Rich Meeting',
        transcript_text: richTranscript,
        created_by: userId
      })
      .returning()
      .execute();
    const noteId = noteResult[0].id;

    const input: FinaliseTranscriptInput = {
      note_id: noteId
    };

    // Execute the handler
    const result = await finaliseTranscript(input);

    // Verify entity extraction
    expect(result.entities['people']).toContain('Alice');
    expect(result.entities['people']).toContain('Bob');
    expect(result.entities['people']).toContain('Charlie');
    expect(result.entities['people']).toContain('Diana');
    
    expect(result.entities['decisions'].length).toBeGreaterThan(0);
    expect(result.entities['risks'].length).toBeGreaterThan(0);
    expect(result.entities['dates'].length).toBeGreaterThan(0);

    // Verify some specific extractions
    expect(result.entities['dates']).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/January 15, 2024|03\/20\/2024|Feb 28, 2024|March 1st, 2024|2\/15\/2024/)
      ])
    );
  });
});