import { db } from '../db';
import { agentEventsTable } from '../db/schema';

export const processAgentProposal = async (agentName: string, inputData: Record<string, any>): Promise<{ agent_event_id: string }> => {
  try {
    // Extract required fields from input data
    const { workspace_id, action, ...agentInput } = inputData;
    
    if (!workspace_id || !action) {
      throw new Error('workspace_id and action are required in inputData');
    }

    // Create a draft agent event for user approval
    const result = await db.insert(agentEventsTable)
      .values({
        workspace_id: workspace_id,
        agent: agentName,
        action: action,
        input: agentInput,
        output: {}, // Empty output as this is a draft proposal
        status: 'draft' // Always create as draft for user approval
      })
      .returning()
      .execute();

    const agentEvent = result[0];
    return {
      agent_event_id: agentEvent.id
    };
  } catch (error) {
    console.error('Agent proposal processing failed:', error);
    throw error;
  }
};