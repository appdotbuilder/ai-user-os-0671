import { db } from '../db';
import { notesTable } from '../db/schema';
import { type CreateNoteInput, type Note } from '../schema';

export async function createNote(input: CreateNoteInput): Promise<Note> {
  try {
    // Insert note record
    const result = await db.insert(notesTable)
      .values({
        workspace_id: input.workspace_id,
        title: input.title,
        source: input.source,
        content_md: input.content_md,
        transcript_text: input.transcript_text || null,
        summary_text: input.summary_text || null,
        entities: input.entities || {},
        created_by: input.created_by
      })
      .returning()
      .execute();

    // Return the created note with proper typing
    const createdNote = result[0];
    return {
      ...createdNote,
      entities: createdNote.entities as Record<string, any>
    };
  } catch (error) {
    console.error('Note creation failed:', error);
    throw error;
  }
}