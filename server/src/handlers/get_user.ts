import { db } from '../db';
import { usersTable } from '../db/schema';
import { eq } from 'drizzle-orm';
import { type User } from '../schema';

export const getUser = async (userId: string): Promise<User | null> => {
  try {
    const results = await db.select()
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .execute();

    if (results.length === 0) {
      return null;
    }

    const user = results[0];
    return {
      ...user,
      llm_provider: user.llm_provider as 'openai' | 'anthropic' | 'google',
      created_at: user.created_at
    };
  } catch (error) {
    console.error('Failed to get user:', error);
    throw error;
  }
};