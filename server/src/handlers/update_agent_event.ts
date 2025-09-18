import { db } from '../db';
import { agentEventsTable } from '../db/schema';
import { type UpdateAgentEventInput, type AgentEvent } from '../schema';
import { eq } from 'drizzle-orm';

export const updateAgentEvent = async (input: UpdateAgentEventInput): Promise<AgentEvent | null> => {
  try {
    // Build the update values object dynamically
    const updateValues: any = {};
    
    if (input.output !== undefined) {
      updateValues.output = input.output;
    }
    
    if (input.status !== undefined) {
      updateValues.status = input.status;
    }

    // If no fields to update, return null
    if (Object.keys(updateValues).length === 0) {
      return null;
    }

    // Update the agent event record
    const result = await db
      .update(agentEventsTable)
      .set(updateValues)
      .where(eq(agentEventsTable.id, input.id))
      .returning()
      .execute();

    // Return the updated record or null if not found
    if (result.length === 0) {
      return null;
    }

    const agentEvent = result[0];
    return {
      ...agentEvent,
      input: agentEvent.input as Record<string, any>,
      output: agentEvent.output as Record<string, any>
    };
  } catch (error) {
    console.error('Agent event update failed:', error);
    throw error;
  }
};