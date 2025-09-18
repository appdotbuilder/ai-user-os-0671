import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, notesTable } from '../db/schema';
import { type GetNotesQuery } from '../schema';
import { getNotes } from '../handlers/get_notes';

describe('getNotes', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  // Helper to create test data
  const createTestData = async () => {
    // Create users
    const users = await db.insert(usersTable)
      .values([
        {
          email: 'user1@test.com',
          display_name: 'User 1',
          timezone: 'UTC',
          llm_provider: 'openai',
          llm_model: 'gpt-4'
        },
        {
          email: 'user2@test.com',
          display_name: 'User 2',
          timezone: 'UTC',
          llm_provider: 'openai',
          llm_model: 'gpt-4'
        }
      ])
      .returning()
      .execute();

    // Create workspaces
    const workspaces = await db.insert(workspacesTable)
      .values([
        {
          owner_id: users[0].id,
          name: 'Workspace 1',
          settings: {}
        },
        {
          owner_id: users[1].id,
          name: 'Workspace 2',
          settings: {}
        }
      ])
      .returning()
      .execute();

    // Create notes with different sources and creators
    const notes = await db.insert(notesTable)
      .values([
        {
          workspace_id: workspaces[0].id,
          title: 'Manual Note 1',
          source: 'manual',
          content_md: '# Manual note content',
          created_by: users[0].id,
          entities: { decisions: [], risks: [] }
        },
        {
          workspace_id: workspaces[0].id,
          title: 'Meeting Note 1',
          source: 'meeting',
          content_md: '# Meeting notes',
          transcript_text: 'Meeting transcript',
          summary_text: 'Meeting summary',
          created_by: users[0].id,
          entities: { decisions: ['Decision 1'], risks: [] }
        },
        {
          workspace_id: workspaces[0].id,
          title: 'Import Note 1',
          source: 'import',
          content_md: '# Imported content',
          created_by: users[1].id,
          entities: { decisions: [], risks: ['Risk 1'] }
        },
        {
          workspace_id: workspaces[1].id,
          title: 'Different Workspace Note',
          source: 'manual',
          content_md: '# Different workspace',
          created_by: users[1].id,
          entities: {}
        }
      ])
      .returning()
      .execute();

    return { users, workspaces, notes };
  };

  it('should get all notes for a workspace', async () => {
    const { workspaces } = await createTestData();

    const query: GetNotesQuery = {
      workspace_id: workspaces[0].id
    };

    const results = await getNotes(query);

    expect(results).toHaveLength(3);
    results.forEach(note => {
      expect(note.workspace_id).toEqual(workspaces[0].id);
      expect(note.id).toBeDefined();
      expect(note.title).toBeDefined();
      expect(note.created_at).toBeInstanceOf(Date);
    });
  });

  it('should filter notes by source', async () => {
    const { workspaces } = await createTestData();

    const query: GetNotesQuery = {
      workspace_id: workspaces[0].id,
      source: 'meeting'
    };

    const results = await getNotes(query);

    expect(results).toHaveLength(1);
    expect(results[0].source).toEqual('meeting');
    expect(results[0].title).toEqual('Meeting Note 1');
    expect(results[0].transcript_text).toEqual('Meeting transcript');
    expect(results[0].summary_text).toEqual('Meeting summary');
  });

  it('should filter notes by creator', async () => {
    const { users, workspaces } = await createTestData();

    const query: GetNotesQuery = {
      workspace_id: workspaces[0].id,
      created_by: users[1].id
    };

    const results = await getNotes(query);

    expect(results).toHaveLength(1);
    expect(results[0].created_by).toEqual(users[1].id);
    expect(results[0].title).toEqual('Import Note 1');
    expect(results[0].source).toEqual('import');
  });

  it('should filter notes by both source and creator', async () => {
    const { users, workspaces } = await createTestData();

    const query: GetNotesQuery = {
      workspace_id: workspaces[0].id,
      source: 'manual',
      created_by: users[0].id
    };

    const results = await getNotes(query);

    expect(results).toHaveLength(1);
    expect(results[0].source).toEqual('manual');
    expect(results[0].created_by).toEqual(users[0].id);
    expect(results[0].title).toEqual('Manual Note 1');
  });

  it('should return empty array when no notes match filters', async () => {
    const { users, workspaces } = await createTestData();

    const query: GetNotesQuery = {
      workspace_id: workspaces[0].id,
      source: 'meeting',
      created_by: users[1].id
    };

    const results = await getNotes(query);

    expect(results).toHaveLength(0);
  });

  it('should return empty array for non-existent workspace', async () => {
    await createTestData();

    const query: GetNotesQuery = {
      workspace_id: '550e8400-e29b-41d4-a716-446655440000' // Random UUID
    };

    const results = await getNotes(query);

    expect(results).toHaveLength(0);
  });

  it('should handle notes with all optional fields populated', async () => {
    const { workspaces } = await createTestData();

    const query: GetNotesQuery = {
      workspace_id: workspaces[0].id,
      source: 'meeting'
    };

    const results = await getNotes(query);
    const meetingNote = results[0];

    expect(meetingNote.transcript_text).toEqual('Meeting transcript');
    expect(meetingNote.summary_text).toEqual('Meeting summary');
    expect(meetingNote.entities).toEqual({ decisions: ['Decision 1'], risks: [] });
    expect(meetingNote.updated_at).toBeInstanceOf(Date);
  });

  it('should handle notes with null optional fields', async () => {
    const { workspaces } = await createTestData();

    const query: GetNotesQuery = {
      workspace_id: workspaces[0].id,
      source: 'manual'
    };

    const results = await getNotes(query);
    const manualNote = results[0];

    expect(manualNote.transcript_text).toBeNull();
    expect(manualNote.summary_text).toBeNull();
    expect(manualNote.entities).toEqual({ decisions: [], risks: [] });
  });
});