import { beforeEach, afterEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { type TranscribeAudioInput } from '../schema';
import { transcribeAudio } from '../handlers/transcribe_audio';

// Valid base64 audio chunk samples
const validBase64Short = 'SGVsbG8gV29ybGQ='; // "Hello World" encoded
const validBase64Medium = 'VGhpcyBpcyBhIGxvbmdlciBhdWRpbyBjaHVuayBmb3IgdGVzdGluZyBwdXJwb3Nlcy4gSXQgc2hvdWxkIHByb2R1Y2UgYSBtb3JlIGNvbXBsZXRlIHRyYW5zY3JpcHRpb24u';
const validBase64Long = 'VGhpcyBpcyBhIHZlcnkgbG9uZyBhdWRpbyBjaHVuayB0aGF0IHNpbXVsYXRlcyBhIGZ1bGwgc2VudGVuY2Ugb3IgcGFyYWdyYXBoIG9mIHNwZWVjaC4gSXQgc2hvdWxkIGdlbmVyYXRlIGEgY29tcGxldGUgdHJhbnNjcmlwdGlvbiB3aXRob3V0IGFueSB0cnVuY2F0aW9uLg==';

const testInput: TranscribeAudioInput = {
  audio_chunk: validBase64Medium
};

const testInputWithMeeting: TranscribeAudioInput = {
  audio_chunk: validBase64Medium,
  meeting_id: '550e8400-e29b-41d4-a716-446655440000'
};

describe('transcribeAudio', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should transcribe audio chunk successfully', async () => {
    const result = await transcribeAudio(testInput);

    expect(result).toBeDefined();
    expect(result.partial_transcript).toBeDefined();
    expect(typeof result.partial_transcript).toBe('string');
    expect(result.partial_transcript.length).toBeGreaterThan(0);
  });

  it('should handle audio chunk with meeting_id', async () => {
    const result = await transcribeAudio(testInputWithMeeting);

    expect(result).toBeDefined();
    expect(result.partial_transcript).toBeDefined();
    expect(typeof result.partial_transcript).toBe('string');
    expect(result.partial_transcript.length).toBeGreaterThan(0);
  });

  it('should handle different audio chunk sizes', async () => {
    // Test short chunk
    const shortResult = await transcribeAudio({
      audio_chunk: validBase64Short
    });
    expect(shortResult.partial_transcript).toBeDefined();

    // Test medium chunk
    const mediumResult = await transcribeAudio({
      audio_chunk: validBase64Medium
    });
    expect(mediumResult.partial_transcript).toBeDefined();

    // Test long chunk
    const longResult = await transcribeAudio({
      audio_chunk: validBase64Long
    });
    expect(longResult.partial_transcript).toBeDefined();

    // All should return valid transcripts
    expect(shortResult.partial_transcript.length).toBeGreaterThan(0);
    expect(mediumResult.partial_transcript.length).toBeGreaterThan(0);
    expect(longResult.partial_transcript.length).toBeGreaterThan(0);
  });

  it('should produce consistent results for same input', async () => {
    const input = { audio_chunk: validBase64Medium };
    
    const result1 = await transcribeAudio(input);
    const result2 = await transcribeAudio(input);

    expect(result1.partial_transcript).toEqual(result2.partial_transcript);
  });

  it('should handle valid base64 strings correctly', async () => {
    const validInputs = [
      { audio_chunk: 'YWJjZA==' }, // "abcd"
      { audio_chunk: 'SGVsbG8=' }, // "Hello"
      { audio_chunk: 'V29ybGQ=' }, // "World"
      { audio_chunk: validBase64Long }
    ];

    for (const input of validInputs) {
      const result = await transcribeAudio(input);
      expect(result.partial_transcript).toBeDefined();
      expect(typeof result.partial_transcript).toBe('string');
      expect(result.partial_transcript.length).toBeGreaterThan(0);
    }
  });

  it('should handle optional meeting_id parameter', async () => {
    // Without meeting_id
    const resultWithout = await transcribeAudio({
      audio_chunk: validBase64Medium
    });

    // With meeting_id
    const resultWith = await transcribeAudio({
      audio_chunk: validBase64Medium,
      meeting_id: '123e4567-e89b-12d3-a456-426614174000'
    });

    expect(resultWithout.partial_transcript).toBeDefined();
    expect(resultWith.partial_transcript).toBeDefined();
    expect(typeof resultWithout.partial_transcript).toBe('string');
    expect(typeof resultWith.partial_transcript).toBe('string');
  });

  it('should reject empty audio chunk', async () => {
    await expect(transcribeAudio({
      audio_chunk: ''
    })).rejects.toThrow(/audio chunk is required/i);
  });

  it('should reject whitespace-only audio chunk', async () => {
    await expect(transcribeAudio({
      audio_chunk: '   '
    })).rejects.toThrow(/audio chunk is required/i);
  });

  it('should reject invalid base64 format', async () => {
    const invalidBase64Inputs = [
      { audio_chunk: 'invalid-base64!' },
      { audio_chunk: 'not@valid#base64' },
      { audio_chunk: 'spaces not allowed' },
      { audio_chunk: '12345!' }
    ];

    for (const input of invalidBase64Inputs) {
      await expect(transcribeAudio(input)).rejects.toThrow(/must be valid base64/i);
    }
  });

  it('should handle edge case base64 strings', async () => {
    const edgeCases = [
      { audio_chunk: 'QQ==' }, // Single character "A"
      { audio_chunk: 'QUI=' }, // Two characters "AB"
      { audio_chunk: 'QUJD' }, // Three characters "ABC"
    ];

    for (const input of edgeCases) {
      const result = await transcribeAudio(input);
      expect(result.partial_transcript).toBeDefined();
      expect(typeof result.partial_transcript).toBe('string');
    }
  });

  it('should return meaningful transcription content', async () => {
    const result = await transcribeAudio({
      audio_chunk: validBase64Medium
    });

    // Should not be empty or just placeholder
    expect(result.partial_transcript).toBeDefined();
    expect(result.partial_transcript.length).toBeGreaterThan(0);
    
    // Should contain meaningful words (not just random characters)
    expect(result.partial_transcript).toMatch(/[a-zA-Z]/);
  });

  it('should handle different chunk patterns consistently', async () => {
    const patterns = [
      'AAAA', // Repeated characters
      'ABCD', // Sequential
      'ZZZ=', // End padding
      'YWJjZGVmZ2hpams=' // Longer sequence
    ];

    const results = [];
    for (const chunk of patterns) {
      const result = await transcribeAudio({ audio_chunk: chunk });
      results.push(result.partial_transcript);
      expect(result.partial_transcript).toBeDefined();
      expect(typeof result.partial_transcript).toBe('string');
    }

    // Different inputs should potentially produce different results
    // (though our mock implementation may not always vary)
    results.forEach(transcript => {
      expect(transcript.length).toBeGreaterThan(0);
    });
  });
});