import { db } from '../db';
import { notesTable } from '../db/schema';
import { type GetNotesQuery, type Note } from '../schema';
import { eq, and, desc, type SQL } from 'drizzle-orm';

export async function getNotes(query: GetNotesQuery): Promise<Note[]> {
  try {
    // Build conditions array for filtering
    const conditions: SQL<unknown>[] = [];

    // Always filter by workspace_id (required field)
    conditions.push(eq(notesTable.workspace_id, query.workspace_id));

    // Add optional filters
    if (query.source) {
      conditions.push(eq(notesTable.source, query.source));
    }

    if (query.created_by) {
      conditions.push(eq(notesTable.created_by, query.created_by));
    }

    // Build query with conditions applied
    const results = await db.select()
      .from(notesTable)
      .where(conditions.length === 1 ? conditions[0] : and(...conditions))
      .orderBy(desc(notesTable.created_at))
      .execute();

    // Map results to ensure proper type compliance
    return results.map(note => ({
      ...note,
      entities: note.entities as Record<string, any>
    }));
  } catch (error) {
    console.error('Get notes failed:', error);
    throw error;
  }
}