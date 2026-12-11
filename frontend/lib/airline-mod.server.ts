import 'server-only';
import { requireUser } from './auth';

/** Airline moderator pages: returns the id of the ONE airline this moderator manages (FLT-01 rule). */
export async function requireAirlineId(): Promise<string | null> {
  const user = await requireUser(['AIRLINE_MOD']);
  return user.providerId ?? null;
}
