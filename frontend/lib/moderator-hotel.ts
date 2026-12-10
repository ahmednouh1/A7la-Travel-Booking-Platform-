import 'server-only';
import { requireUser } from './auth';

/** Hotel moderator guard: returns the id of the ONE hotel this moderator manages (null if none assigned). */
export async function requireHotelMod() {
  const user = await requireUser(['HOTEL_MOD']);
  return { user, hotelId: user.providerId ?? null };
}

export const NO_HOTEL_MESSAGE = 'No hotel is assigned to your account yet. Ask an administrator to link one.';

export { parseList } from './moderator-hotel-utils';
