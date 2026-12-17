
import 'server-only';
import { ApiError } from './api-error';
import { apiServer } from './api.server';

// providerId = the airline or hotel a moderator manages (sent by GET /auth/me)
export type SessionUser = {
  userId: string;
  email: string;
  role: string;
  providerId?: string;
  mustChangePassword?: boolean; // ACC-07a: temporary password, must be changed first
  emailVerified?: boolean; // ACC-02 (bonus): false until the emailed link is opened
};

/** Returns the logged-in user, or null for guests. Used by layouts and protected pages. */
export async function getSession(): Promise<SessionUser | null> {
  try {
    return await apiServer<SessionUser>('/auth/me');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}
