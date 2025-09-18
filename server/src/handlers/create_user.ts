import { db } from '../db';
import { usersTable } from '../db/schema';
import { type CreateUserInput, type User } from '../schema';

export const createUser = async (input: CreateUserInput): Promise<User> => {
  try {
    // Insert user record
    const result = await db.insert(usersTable)
      .values({
        email: input.email,
        display_name: input.display_name,
        timezone: input.timezone,
        llm_provider: input.llm_provider,
        llm_model: input.llm_model
      })
      .returning()
      .execute();

    // Type assertion to ensure enum values are properly typed
    const user = result[0];
    return {
      ...user,
      llm_provider: user.llm_provider as User['llm_provider']
    };
  } catch (error) {
    console.error('User creation failed:', error);
    throw error;
  }
};