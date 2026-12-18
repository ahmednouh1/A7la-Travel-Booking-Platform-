import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { Role } from '../../common/role.enum';

export enum UserStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  DEACTIVATED = 'DEACTIVATED',
}

export type UserDocument = HydratedDocument<User>;

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true, select: false })
  passwordHash: string;

  @Prop({ required: true, trim: true })
  firstName: string;

  @Prop({ required: true, trim: true })
  lastName: string;

  // ACC-09: optional contact phone and the currency prices are shown in
  @Prop({ type: String, trim: true, default: null })
  phone: string | null;

  @Prop({ type: String, default: 'EGP' })
  preferredCurrency: string;

  // ACC-01: when the terms of service and privacy policy were accepted
  @Prop({ type: Date, default: null })
  termsAcceptedAt: Date | null;

  @Prop({ type: String, enum: Role, default: Role.USER })
  role: Role;

  @Prop({ type: String, enum: UserStatus, default: UserStatus.ACTIVE })
  status: UserStatus;

  @Prop({ default: 0 })
  failedLoginAttempts: number;

  @Prop({ type: Date, default: null })
  lockedUntil: Date | null;

  // ACC-07a / ACC-13: set by an admin password reset or a new moderator account;
  // the user must choose their own password before using anything else
  @Prop({ default: false })
  mustChangePassword: boolean;

  // ACC-02 (bonus): false only for accounts registered after email verification was added
  // and not verified yet. Older accounts have no value and count as verified.
  @Prop({ type: Boolean })
  emailVerified?: boolean;

  @Prop({ type: Date, default: null })
  emailVerifiedAt: Date | null;

  // ACC-02 / ACC-07 (bonus): only the SHA-256 hash of a one-time link token is stored
  @Prop({ type: String, default: null, select: false })
  emailVerifyTokenHash: string | null;

  @Prop({ type: Date, default: null })
  emailVerifySentAt: Date | null;

  @Prop({ type: String, default: null, select: false })
  passwordResetTokenHash: string | null;

  @Prop({ type: Date, default: null, select: false })
  passwordResetExpires: Date | null;

  @Prop({ type: Date, default: null })
  passwordResetSentAt: Date | null;

  // only for AIRLINE_MOD / HOTEL_MOD: their airline or hotel id
  @Prop({ type: Types.ObjectId, default: null })
  assignedProviderId: Types.ObjectId | null;
}

export const UserSchema = SchemaFactory.createForClass(User);