import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { type CreateCalendarDraftInput } from '../schema';
import { createCalendarDraft } from '../handlers/create_calendar_draft';

// Test input
const testInput: CreateCalendarDraftInput = {
  title: 'Team Meeting',
  start: new Date('2024-01-15T10:00:00Z'),
  end: new Date('2024-01-15T11:00:00Z'),
  attendees: ['john@example.com', 'jane@example.com']
};

describe('createCalendarDraft', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should create calendar draft successfully', async () => {
    const result = await createCalendarDraft(testInput);

    // Verify returned structure
    expect(result.calendar_event_draft).toBeDefined();
    expect(result.calendar_event_draft['id']).toBeDefined();
    expect(typeof result.calendar_event_draft['id']).toEqual('string');
    expect(result.calendar_event_draft['title']).toEqual('Team Meeting');
    expect(result.calendar_event_draft['start']).toEqual('2024-01-15T10:00:00.000Z');
    expect(result.calendar_event_draft['end']).toEqual('2024-01-15T11:00:00.000Z');
    expect(result.calendar_event_draft['attendees']).toEqual(['john@example.com', 'jane@example.com']);
    expect(result.calendar_event_draft['status']).toEqual('draft');
    expect(result.calendar_event_draft['created_at']).toBeDefined();
  });

  it('should handle input without attendees', async () => {
    const inputWithoutAttendees: CreateCalendarDraftInput = {
      title: 'Solo Work Session',
      start: new Date('2024-01-16T14:00:00Z'),
      end: new Date('2024-01-16T15:00:00Z')
    };

    const result = await createCalendarDraft(inputWithoutAttendees);

    expect(result.calendar_event_draft['attendees']).toEqual([]);
    expect(result.calendar_event_draft['title']).toEqual('Solo Work Session');
  });

  it('should handle date conversion correctly', async () => {
    const specificDateInput: CreateCalendarDraftInput = {
      title: 'Date Test Meeting',
      start: new Date('2024-12-25T09:30:00Z'),
      end: new Date('2024-12-25T10:45:00Z'),
      attendees: ['santa@northpole.com']
    };

    const result = await createCalendarDraft(specificDateInput);

    expect(result.calendar_event_draft['start']).toEqual('2024-12-25T09:30:00.000Z');
    expect(result.calendar_event_draft['end']).toEqual('2024-12-25T10:45:00.000Z');
  });

  it('should generate unique IDs for each draft', async () => {
    const result1 = await createCalendarDraft(testInput);
    const result2 = await createCalendarDraft(testInput);

    expect(result1.calendar_event_draft['id']).not.toEqual(result2.calendar_event_draft['id']);
    expect(typeof result1.calendar_event_draft['id']).toEqual('string');
    expect(typeof result2.calendar_event_draft['id']).toEqual('string');
  });

  it('should validate email format in attendees array', async () => {
    const inputWithValidEmails: CreateCalendarDraftInput = {
      title: 'Email Validation Test',
      start: new Date('2024-02-01T10:00:00Z'),
      end: new Date('2024-02-01T11:00:00Z'),
      attendees: ['valid@email.com', 'another.valid+email@domain.co.uk']
    };

    const result = await createCalendarDraft(inputWithValidEmails);

    expect(result.calendar_event_draft['attendees']).toEqual([
      'valid@email.com',
      'another.valid+email@domain.co.uk'
    ]);
  });

  it('should preserve all input data in output', async () => {
    const complexInput: CreateCalendarDraftInput = {
      title: 'Complex Meeting with Many Attendees',
      start: new Date('2024-03-15T14:30:00Z'),
      end: new Date('2024-03-15T16:00:00Z'),
      attendees: ['alice@company.com', 'bob@company.com', 'charlie@company.com']
    };

    const result = await createCalendarDraft(complexInput);
    const draft = result.calendar_event_draft;

    // Verify all input data is preserved
    expect(draft['title']).toEqual(complexInput.title);
    expect(new Date(draft['start'] as string)).toEqual(complexInput.start);
    expect(new Date(draft['end'] as string)).toEqual(complexInput.end);
    expect(draft['attendees']).toEqual(complexInput.attendees);
    
    // Verify additional metadata
    expect(draft['status']).toEqual('draft');
    expect(draft['id']).toBeDefined();
    expect(draft['created_at']).toBeDefined();
  });

  it('should handle date objects correctly', async () => {
    const now = new Date();
    const oneHourLater = new Date(now.getTime() + 60 * 60 * 1000);

    const dynamicInput: CreateCalendarDraftInput = {
      title: 'Dynamic Date Test',
      start: now,
      end: oneHourLater,
      attendees: ['dynamic@test.com']
    };

    const result = await createCalendarDraft(dynamicInput);

    // Parse the returned dates and compare
    const returnedStart = new Date(result.calendar_event_draft['start'] as string);
    const returnedEnd = new Date(result.calendar_event_draft['end'] as string);

    expect(returnedStart.getTime()).toEqual(now.getTime());
    expect(returnedEnd.getTime()).toEqual(oneHourLater.getTime());
  });

  it('should create draft with minimal required fields only', async () => {
    const minimalInput: CreateCalendarDraftInput = {
      title: 'Minimal Meeting',
      start: new Date('2024-04-01T09:00:00Z'),
      end: new Date('2024-04-01T10:00:00Z')
      // No attendees provided
    };

    const result = await createCalendarDraft(minimalInput);

    expect(result.calendar_event_draft['title']).toEqual('Minimal Meeting');
    expect(result.calendar_event_draft['attendees']).toEqual([]);
    expect(result.calendar_event_draft['status']).toEqual('draft');
  });
});