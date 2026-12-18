import { isValidObjectId, Types } from 'mongoose';

/**
 * Ids are saved as ObjectId here (payments, refunds) but arrive as text from the JWT and the URL.
 * The schemas use `Types.ObjectId`, which Mongoose 9 treats as Mixed, so nothing converts them:
 * match both forms, like flight-bookings does.
 */
export const sameId = (id: string) =>
  ({ $in: isValidObjectId(id) ? [id, new Types.ObjectId(id)] : [id] }) as unknown as string;
