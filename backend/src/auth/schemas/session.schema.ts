import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type SessionDocument = HydratedDocument<Session>;

/**
 * ACC-06: one row per login. The JWT carries the session id (sid), so logout can end the
 * session on the server (a copied cookie stops working) and inactivity can be enforced.
 */
@Schema({ timestamps: true })
export class Session {
  @Prop({ required: true, unique: true })
  sid: string;

  @Prop({ type: Types.ObjectId, required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ type: Date, required: true })
  lastSeenAt: Date;

  @Prop({ type: Date, default: null })
  revokedAt: Date | null;
}

export const SessionSchema = SchemaFactory.createForClass(Session);
// rows clean themselves up a day after the last activity
SessionSchema.index({ lastSeenAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });
