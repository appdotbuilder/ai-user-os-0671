import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable } from '../db/schema';
import { type CreateUserInput } from '../schema';
import { createUser } from '../handlers/create_user';
import { eq } from 'drizzle-orm';

// Test input with all required fields
const testInput: CreateUserInput = {
  email: 'test@example.com',
  display_name: 'Test User',
  timezone: 'America/New_York',
  llm_provider: 'openai',
  llm_model: 'gpt-4'
};

describe('createUser', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should create a user with all required fields', async () => {
    const result = await createUser(testInput);

    // Verify all fields are correctly set
    expect(result.email).toEqual('test@example.com');
    expect(result.display_name).toEqual('Test User');
    expect(result.timezone).toEqual('America/New_York');
    expect(result.llm_provider).toEqual('openai');
    expect(result.llm_model).toEqual('gpt-4');
    expect(result.id).toBeDefined();
    expect(typeof result.id).toBe('string');
    expect(result.created_at).toBeInstanceOf(Date);
  });

  it('should save user to database', async () => {
    const result = await createUser(testInput);

    // Verify user was saved to database
    const users = await db.select()
      .from(usersTable)
      .where(eq(usersTable.id, result.id))
      .execute();

    expect(users).toHaveLength(1);
    expect(users[0].email).toEqual('test@example.com');
    expect(users[0].display_name).toEqual('Test User');
    expect(users[0].timezone).toEqual('America/New_York');
    expect(users[0].llm_provider).toEqual('openai');
    expect(users[0].llm_model).toEqual('gpt-4');
    expect(users[0].created_at).toBeInstanceOf(Date);
  });

  it('should create users with different LLM providers', async () => {
    const anthropicInput: CreateUserInput = {
      email: 'anthropic@example.com',
      display_name: 'Anthropic User',
      timezone: 'UTC',
      llm_provider: 'anthropic',
      llm_model: 'claude-3-opus'
    };

    const googleInput: CreateUserInput = {
      email: 'google@example.com',
      display_name: 'Google User',
      timezone: 'Europe/London',
      llm_provider: 'google',
      llm_model: 'gemini-pro'
    };

    const anthropicUser = await createUser(anthropicInput);
    const googleUser = await createUser(googleInput);

    expect(anthropicUser.llm_provider).toEqual('anthropic');
    expect(anthropicUser.llm_model).toEqual('claude-3-opus');
    expect(googleUser.llm_provider).toEqual('google');
    expect(googleUser.llm_model).toEqual('gemini-pro');
  });

  it('should enforce unique email constraint', async () => {
    // Create first user
    await createUser(testInput);

    // Attempt to create second user with same email
    const duplicateInput: CreateUserInput = {
      ...testInput,
      display_name: 'Different Name'
    };

    await expect(createUser(duplicateInput)).rejects.toThrow(/duplicate key value/i);
  });

  it('should handle different timezone formats', async () => {
    const timezoneTests = [
      'UTC',
      'America/Los_Angeles',
      'Europe/Berlin',
      'Asia/Tokyo',
      'Australia/Sydney'
    ];

    for (const timezone of timezoneTests) {
      const input: CreateUserInput = {
        email: `test-${timezone.replace(/\//g, '-').toLowerCase()}@example.com`,
        display_name: `User in ${timezone}`,
        timezone,
        llm_provider: 'openai',
        llm_model: 'gpt-4'
      };

      const result = await createUser(input);
      expect(result.timezone).toEqual(timezone);
    }
  });

  it('should generate unique IDs for each user', async () => {
    const input1: CreateUserInput = {
      email: 'user1@example.com',
      display_name: 'User One',
      timezone: 'UTC',
      llm_provider: 'openai',
      llm_model: 'gpt-4'
    };

    const input2: CreateUserInput = {
      email: 'user2@example.com',
      display_name: 'User Two',
      timezone: 'UTC',
      llm_provider: 'anthropic',
      llm_model: 'claude-3-opus'
    };

    const user1 = await createUser(input1);
    const user2 = await createUser(input2);

    expect(user1.id).toBeDefined();
    expect(user2.id).toBeDefined();
    expect(user1.id).not.toEqual(user2.id);
    expect(typeof user1.id).toBe('string');
    expect(typeof user2.id).toBe('string');
  });
});