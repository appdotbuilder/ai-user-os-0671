import { db } from '../db';
import { notesTable } from '../db/schema';
import { type FinaliseTranscriptInput, type Note } from '../schema';
import { eq } from 'drizzle-orm';

export const finaliseTranscript = async (input: FinaliseTranscriptInput): Promise<Note> => {
  try {
    // First, get the note to ensure it exists and has transcript_text
    const existingNotes = await db.select()
      .from(notesTable)
      .where(eq(notesTable.id, input.note_id))
      .execute();

    if (existingNotes.length === 0) {
      throw new Error(`Note with id ${input.note_id} not found`);
    }

    const note = existingNotes[0];

    if (!note.transcript_text || note.transcript_text.trim().length === 0) {
      throw new Error('Note has no transcript text to process');
    }

    // Process the transcript to extract summary and entities
    // In a real implementation, this would call the NoteTakingAgent
    const processedData = await processTranscriptWithAgent(note.transcript_text);

    // Update the note with the processed summary and entities
    const updatedNotes = await db.update(notesTable)
      .set({
        summary_text: processedData.summary_text,
        entities: processedData.entities as Record<string, any>,
        updated_at: new Date()
      })
      .where(eq(notesTable.id, input.note_id))
      .returning()
      .execute();

    const updatedNote = updatedNotes[0];
    return {
      ...updatedNote,
      entities: updatedNote.entities as Record<string, any>
    };
  } catch (error) {
    console.error('Transcript finalisation failed:', error);
    throw error;
  }
};

// Mock function that simulates processing transcript with NoteTakingAgent
// In a real implementation, this would call an actual AI service
async function processTranscriptWithAgent(transcriptText: string): Promise<{
  summary_text: string;
  entities: Record<string, any>;
}> {
  // Simulate processing time
  await new Promise(resolve => setTimeout(resolve, 100));

  // Extract key information from transcript (simplified simulation)
  const words = transcriptText.toLowerCase().split(/\s+/);
  
  // Simple keyword-based entity extraction (mock implementation)
  const decisions = extractDecisions(transcriptText);
  const risks = extractRisks(transcriptText);
  const people = extractPeople(transcriptText);
  const dates = extractDates(transcriptText);

  // Generate a simple summary (mock implementation)
  const summary_text = generateSummary(transcriptText, { decisions, risks, people, dates });

  return {
    summary_text,
    entities: {
      decisions,
      risks,
      people,
      dates
    }
  };
}

function extractDecisions(text: string): string[] {
  const decisionKeywords = ['decided', 'agreed', 'concluded', 'resolved', 'determined'];
  const sentences = text.split(/[.!?]+/);
  
  return sentences
    .filter(sentence => 
      decisionKeywords.some(keyword => 
        sentence.toLowerCase().includes(keyword)
      )
    )
    .map(sentence => sentence.trim())
    .filter(sentence => sentence.length > 0)
    .slice(0, 5); // Limit to 5 decisions
}

function extractRisks(text: string): string[] {
  const riskKeywords = ['risk', 'concern', 'issue', 'problem', 'challenge', 'blocker'];
  const sentences = text.split(/[.!?]+/);
  
  return sentences
    .filter(sentence => 
      riskKeywords.some(keyword => 
        sentence.toLowerCase().includes(keyword)
      )
    )
    .map(sentence => sentence.trim())
    .filter(sentence => sentence.length > 0)
    .slice(0, 5); // Limit to 5 risks
}

function extractPeople(text: string): string[] {
  // Simple name extraction - looks for capitalized words that could be names
  const words = text.split(/\s+/);
  const namePattern = /^[A-Z][a-z]+$/;
  
  return words
    .filter(word => namePattern.test(word))
    .filter((name, index, arr) => arr.indexOf(name) === index) // Remove duplicates
    .slice(0, 10); // Limit to 10 people
}

function extractDates(text: string): string[] {
  // Simple date extraction patterns
  const datePatterns = [
    /\b\d{1,2}\/\d{1,2}\/\d{4}\b/g,
    /\b\d{1,2}-\d{1,2}-\d{4}\b/g,
    /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4}\b/g,
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2},?\s+\d{4}\b/g
  ];
  
  const dates: string[] = [];
  
  datePatterns.forEach(pattern => {
    const matches = text.match(pattern);
    if (matches) {
      dates.push(...matches);
    }
  });
  
  return dates
    .filter((date, index, arr) => arr.indexOf(date) === index) // Remove duplicates
    .slice(0, 5); // Limit to 5 dates
}

function generateSummary(text: string, entities: {
  decisions: string[];
  risks: string[];
  people: string[];
  dates: string[];
}): string {
  const wordCount = text.split(/\s+/).length;
  
  let summary = `Meeting transcript processed with ${wordCount} words. `;
  
  if (entities.decisions.length > 0) {
    summary += `Key decisions were made regarding ${entities.decisions.length} items. `;
  }
  
  if (entities.risks.length > 0) {
    summary += `${entities.risks.length} risks or concerns were identified. `;
  }
  
  if (entities.people.length > 0) {
    summary += `Meeting involved ${entities.people.length} participants including ${entities.people.slice(0, 3).join(', ')}${entities.people.length > 3 ? ' and others' : ''}. `;
  }
  
  if (entities.dates.length > 0) {
    summary += `Important dates mentioned: ${entities.dates.slice(0, 2).join(', ')}${entities.dates.length > 2 ? ' and others' : ''}.`;
  }
  
  return summary.trim();
}