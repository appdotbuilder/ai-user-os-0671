import { initTRPC } from '@trpc/server';
import { createHTTPServer } from '@trpc/server/adapters/standalone';
import 'dotenv/config';
import cors from 'cors';
import superjson from 'superjson';
import { z } from 'zod';

// Import schemas
import {
  createUserInputSchema,
  createWorkspaceInputSchema,
  createNoteInputSchema,
  updateNoteInputSchema,
  createTaskInputSchema,
  updateTaskInputSchema,
  createReminderInputSchema,
  createAgentEventInputSchema,
  updateAgentEventInputSchema,
  getTasksQuerySchema,
  getNotesQuerySchema,
  getAgentEventsQuerySchema,
  transcribeAudioInputSchema,
  finaliseTranscriptInputSchema,
  createCalendarDraftInputSchema
} from './schema';

// Import handlers
import { createUser } from './handlers/create_user';
import { getUser } from './handlers/get_user';
import { createWorkspace } from './handlers/create_workspace';
import { getUserWorkspaces } from './handlers/get_workspaces';
import { createNote } from './handlers/create_note';
import { updateNote } from './handlers/update_note';
import { getNotes } from './handlers/get_notes';
import { createTask } from './handlers/create_task';
import { updateTask } from './handlers/update_task';
import { getTasks } from './handlers/get_tasks';
import { createReminder } from './handlers/create_reminder';
import { getUpcomingReminders } from './handlers/get_reminders';
import { createAgentEvent } from './handlers/create_agent_event';
import { updateAgentEvent } from './handlers/update_agent_event';
import { getAgentEvents } from './handlers/get_agent_events';
import { transcribeAudio } from './handlers/transcribe_audio';
import { finaliseTranscript } from './handlers/finalise_transcript';
import { createCalendarDraft } from './handlers/create_calendar_draft';
import { processAgentProposal } from './handlers/process_agent_proposal';
import { confirmAgentAction } from './handlers/confirm_agent_action';

const t = initTRPC.create({
  transformer: superjson,
});

const publicProcedure = t.procedure;
const router = t.router;

const appRouter = router({
  // Health check
  healthcheck: publicProcedure.query(() => {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }),

  // User management
  createUser: publicProcedure
    .input(createUserInputSchema)
    .mutation(({ input }) => createUser(input)),

  getUser: publicProcedure
    .input(z.object({ userId: z.string().uuid() }))
    .query(({ input }) => getUser(input.userId)),

  // Workspace management
  createWorkspace: publicProcedure
    .input(createWorkspaceInputSchema)
    .mutation(({ input }) => createWorkspace(input)),

  getUserWorkspaces: publicProcedure
    .input(z.object({ userId: z.string().uuid() }))
    .query(({ input }) => getUserWorkspaces(input.userId)),

  // Note management
  createNote: publicProcedure
    .input(createNoteInputSchema)
    .mutation(({ input }) => createNote(input)),

  updateNote: publicProcedure
    .input(updateNoteInputSchema)
    .mutation(({ input }) => updateNote(input)),

  getNotes: publicProcedure
    .input(getNotesQuerySchema)
    .query(({ input }) => getNotes(input)),

  // Task management
  createTask: publicProcedure
    .input(createTaskInputSchema)
    .mutation(({ input }) => createTask(input)),

  updateTask: publicProcedure
    .input(updateTaskInputSchema)
    .mutation(({ input }) => updateTask(input)),

  getTasks: publicProcedure
    .input(getTasksQuerySchema)
    .query(({ input }) => getTasks(input)),

  // Reminder management
  createReminder: publicProcedure
    .input(createReminderInputSchema)
    .mutation(({ input }) => createReminder(input)),

  getUpcomingReminders: publicProcedure
    .input(z.object({ userId: z.string().uuid(), limit: z.number().optional() }))
    .query(({ input }) => getUpcomingReminders(input.userId, input.limit)),

  // Agent event management
  createAgentEvent: publicProcedure
    .input(createAgentEventInputSchema)
    .mutation(({ input }) => createAgentEvent(input)),

  updateAgentEvent: publicProcedure
    .input(updateAgentEventInputSchema)
    .mutation(({ input }) => updateAgentEvent(input)),

  getAgentEvents: publicProcedure
    .input(getAgentEventsQuerySchema)
    .query(({ input }) => getAgentEvents(input)),

  // Audio transcription and meeting processing
  transcribeAudio: publicProcedure
    .input(transcribeAudioInputSchema)
    .mutation(({ input }) => transcribeAudio(input)),

  finaliseTranscript: publicProcedure
    .input(finaliseTranscriptInputSchema)
    .mutation(({ input }) => finaliseTranscript(input)),

  // Calendar integration
  createCalendarDraft: publicProcedure
    .input(createCalendarDraftInputSchema)
    .mutation(({ input }) => createCalendarDraft(input)),

  // Agent proposal workflow
  processAgentProposal: publicProcedure
    .input(z.object({
      agent: z.string(),
      inputData: z.record(z.any())
    }))
    .mutation(({ input }) => processAgentProposal(input.agent, input.inputData)),

  confirmAgentAction: publicProcedure
    .input(z.object({ agentEventId: z.string().uuid() }))
    .mutation(({ input }) => confirmAgentAction(input.agentEventId)),
});

export type AppRouter = typeof appRouter;

async function start() {
  const port = process.env['SERVER_PORT'] || 2022;
  const server = createHTTPServer({
    middleware: (req, res, next) => {
      cors()(req, res, next);
    },
    router: appRouter,
    createContext() {
      return {};
    },
  });
  server.listen(port);
  console.log(`AI User OS TRPC server listening at port: ${port}`);
}

start();