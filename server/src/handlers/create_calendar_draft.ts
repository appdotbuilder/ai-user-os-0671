import { type CreateCalendarDraftInput } from '../schema';

export const createCalendarDraft = async (
  input: CreateCalendarDraftInput
): Promise<{ calendar_event_draft: Record<string, any> }> => {
  try {
    // Create calendar draft data
    // In a real implementation, this would integrate with Google Calendar API
    const calendarDraftData = {
      id: crypto.randomUUID(),
      title: input.title,
      start: input.start.toISOString(),
      end: input.end.toISOString(),
      attendees: input.attendees || [],
      status: 'draft',
      created_at: new Date().toISOString()
    };

    return {
      calendar_event_draft: calendarDraftData
    };
  } catch (error) {
    console.error('Calendar draft creation failed:', error);
    throw error;
  }
};