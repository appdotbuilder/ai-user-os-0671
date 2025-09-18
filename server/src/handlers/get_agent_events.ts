import { db } from '../db';
import { agentEventsTable } from '../db/schema';
import { type GetAgentEventsQuery, type AgentEvent } from '../schema';
import { eq, and, desc, type SQL } from 'drizzle-orm';

export const getAgentEvents = async (query: GetAgentEventsQuery): Promise<AgentEvent[]> => {
  try {
    // Build conditions array for filtering
    const conditions: SQL<unknown>[] = [];
    
    // Always filter by workspace_id (required field)
    conditions.push(eq(agentEventsTable.workspace_id, query.workspace_id));

    // Add optional filters
    if (query.status) {
      conditions.push(eq(agentEventsTable.status, query.status));
    }

    if (query.agent) {
      conditions.push(eq(agentEventsTable.agent, query.agent));
    }

    // Build and execute query with proper chaining
    const results = await db.select()
      .from(agentEventsTable)
      .where(conditions.length === 1 ? conditions[0] : and(...conditions))
      .orderBy(desc(agentEventsTable.created_at))
      .execute();

    // Convert JSON fields to proper types
    return results.map(result => ({
      ...result,
      input: result.input as Record<string, any>,
      output: result.output as Record<string, any>
    }));
  } catch (error) {
    console.error('Get agent events failed:', error);
    throw error;
  }
};