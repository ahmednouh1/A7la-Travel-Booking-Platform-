import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { randomUUID } from 'crypto';
import { Session, SessionDocument } from './schemas/session.schema';
import { INACTIVITY_MINUTES } from './auth.constants';

const TOUCH_EVERY_MS = 60 * 1000; // write lastSeenAt at most once a minute

/** ACC-06: server-side sessions (logout revokes, 30 minutes without activity expires). */
@Injectable()
export class SessionsService {
  constructor(@InjectModel(Session.name) private readonly sessions: Model<SessionDocument>) {}

  async start(userId: string): Promise<string> {
    const sid = randomUUID();
    await this.sessions.create({ sid, userId: new Types.ObjectId(userId), lastSeenAt: new Date() });
    return sid;
  }

  /** Throws 401 when the session was ended or has been idle too long; otherwise records activity. */
  async touch(sid: string | undefined, userId: string): Promise<void> {
    if (!sid) throw new UnauthorizedException('Session is no longer valid, please log in again');
    const session = await this.sessions.findOne({ sid, userId: new Types.ObjectId(userId) });
    if (!session || session.revokedAt) {
      throw new UnauthorizedException('Session is no longer valid, please log in again');
    }
    const now = Date.now();
    const idleMs = now - session.lastSeenAt.getTime();
    if (idleMs > INACTIVITY_MINUTES * 60 * 1000) {
      session.revokedAt = new Date(now);
      await session.save();
      throw new UnauthorizedException(
        `Your session expired after ${INACTIVITY_MINUTES} minutes of inactivity, please log in again`,
      );
    }
    if (idleMs > TOUCH_EVERY_MS) {
      await this.sessions.updateOne({ _id: session._id }, { $set: { lastSeenAt: new Date(now) } });
    }
  }

  revoke(sid: string) {
    return this.sessions.updateOne({ sid, revokedAt: null }, { $set: { revokedAt: new Date() } });
  }

  revokeAllForUser(userId: string) {
    return this.sessions.updateMany(
      { userId: new Types.ObjectId(userId), revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }
}
