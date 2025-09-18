import { db } from '../db';
import { workspacesTable } from '../db/schema';
import { type Workspace } from '../schema';
import { eq } from 'drizzle-orm';

export async function getUserWorkspaces(userId: string): Promise<Workspace[]> {
  try {
    // Query workspaces where user is the owner
    // Note: Based on the schema, users can only own workspaces, not be members
    // If membership functionality is added later, this would need to be extended with joins
    const results = await db.select()
      .from(workspacesTable)
      .where(eq(workspacesTable.owner_id, userId))
      .execute();

    // Convert the results to match the expected Workspace type
    return results.map(workspace => ({
      ...workspace,
      settings: workspace.settings as Record<string, any>
    }));
  } catch (error) {
    console.error('Failed to fetch user workspaces:', error);
    throw error;
  }
}