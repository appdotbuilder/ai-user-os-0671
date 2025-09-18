import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable } from '../db/schema';
import { type CreateUserInput } from '../schema';
import { getUser } from '../handlers/get_user';

// Test user data
const testUser: CreateUserInput = {
  email: 'test@example.com',
  display_name: 'Test User',
  timezone: 'America/New_York',
  llm_provider: 'openai',
  llm_model: 'gpt-4'
};

describe('getUser', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should retrieve an existing user by ID', async () => {
    // Create a test user
    const insertResult = await db.insert(usersTable)
      .values({
        email: testUser.email,
        display_name: testUser.display_name,
        timezone: testUser.timezone,
        llm_provider: testUser.llm_provider,
        llm_model: testUser.llm_model
      })
      .returning()
      .execute();

    const createdUser = insertResult[0];

    // Retrieve the user
    const result = await getUser(createdUser.id);

    // Verify the user was retrieved correctly
    expect(result).not.toBeNull();
    expect(result!.id).toEqual(createdUser.id);
    expect(result!.email).toEqual('test@example.com');
    expect(result!.display_name).toEqual('Test User');
    expect(result!.timezone).toEqual('America/New_York');
    expect(result!.llm_provider).toEqual('openai');
    expect(result!.llm_model).toEqual('gpt-4');
    expect(result!.created_at).toBeInstanceOf(Date);
  });

  it('should return null when user does not exist', async () => {
    // Try to retrieve a non-existent user
    const result = await getUser('00000000-0000-0000-0000-000000000000');

    expect(result).toBeNull();
  });

  it('should handle invalid UUID format', async () => {
    // Test with invalid UUID
    await expect(getUser('invalid-uuid')).rejects.toThrow();
  });

  it('should retrieve user with all required fields', async () => {
    // Create a user with all fields
    const insertResult = await db.insert(usersTable)
      .values({
        email: 'complete@example.com',
        display_name: 'Complete User',
        timezone: 'Europe/London',
        llm_provider: 'anthropic',
        llm_model: 'claude-3-opus'
      })
      .returning()
      .execute();

    const createdUser = insertResult[0];
    const result = await getUser(createdUser.id);

    expect(result).not.toBeNull();
    expect(typeof result!.id).toBe('string');
    expect(typeof result!.email).toBe('string');
    expect(typeof result!.display_name).toBe('string');
    expect(typeof result!.timezone).toBe('string');
    expect(typeof result!.llm_provider).toBe('string');
    expect(typeof result!.llm_model).toBe('string');
    expect(result!.created_at).toBeInstanceOf(Date);
  });

  it('should handle multiple users and return only the requested one', async () => {
    // Create multiple users
    const user1Result = await db.insert(usersTable)
      .values({
        email: 'user1@example.com',
        display_name: 'User One',
        timezone: 'America/New_York',
        llm_provider: 'openai',
        llm_model: 'gpt-4'
      })
      .returning()
      .execute();

    const user2Result = await db.insert(usersTable)
      .values({
        email: 'user2@example.com',
        display_name: 'User Two',
        timezone: 'Europe/Paris',
        llm_provider: 'google',
        llm_model: 'gemini-pro'
      })
      .returning()
      .execute();

    const user1 = user1Result[0];
    const user2 = user2Result[0];

    // Retrieve first user
    const result1 = await getUser(user1.id);
    expect(result1).not.toBeNull();
    expect(result1!.email).toEqual('user1@example.com');
    expect(result1!.display_name).toEqual('User One');

    // Retrieve second user
    const result2 = await getUser(user2.id);
    expect(result2).not.toBeNull();
    expect(result2!.email).toEqual('user2@example.com');
    expect(result2!.display_name).toEqual('User Two');
  });
});