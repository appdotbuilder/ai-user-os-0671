import { db } from '../db';
import { notesTable } from '../db/schema';
import { type UpdateNoteInput, type Note } from '../schema';
import { eq } from 'drizzle-orm';

export const updateNote = async (input: UpdateNoteInput): Promise<Note | null> => {
  try {
    // Build the update object with only provided fields
    const updateData: Partial<typeof notesTable.$inferInsert> = {
      updated_at: new Date()
    };

    if (input.title !== undefined) {
      updateData.title = input.title;
    }

    if (input.content_md !== undefined) {
      updateData.content_md = input.content_md;
    }

    if (input.transcript_text !== undefined) {
      updateData.transcript_text = input.transcript_text;
    }

    if (input.summary_text !== undefined) {
      updateData.summary_text = input.summary_text;
    }

    if (input.entities !== undefined) {
      updateData.entities = input.entities;
    }

    // Update the note and return the updated record
    const result = await db.update(notesTable)
      .set(updateData)
      .where(eq(notesTable.id, input.id))
      .returning()
      .execute();

    if (result.length === 0) {
      return null; // Note not found
    }

    // Type assertion needed because database JSON fields return unknown but schema expects Record<string, any>
    return result[0] as Note;
  } catch (error) {
    console.error('Note update failed:', error);
    throw error;
  }
};