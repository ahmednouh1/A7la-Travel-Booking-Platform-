import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

// GEN-09: a post, comment, review or itinerary can be reported
export enum ReportTargetType {
  POST = 'POST',
  COMMENT = 'COMMENT',
  REVIEW = 'REVIEW',
  ITINERARY = 'ITINERARY',
}

// GEN-10 (Ali): admin dismisses or takes action
export enum ReportStatus {
  OPEN = 'OPEN',
  DISMISSED = 'DISMISSED',
  ACTION_TAKEN = 'ACTION_TAKEN',
}

export type ReportDocument = HydratedDocument<Report>;

@Schema({ timestamps: true })
export class Report {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  reporterId: Types.ObjectId;

  @Prop({ type: String, enum: ReportTargetType, required: true })
  targetType: ReportTargetType;

  @Prop({ type: Types.ObjectId, required: true })
  targetId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 500 })
  reason: string;

  @Prop({ type: String, enum: ReportStatus, default: ReportStatus.OPEN, index: true })
  status: ReportStatus;
}

export const ReportSchema = SchemaFactory.createForClass(Report);

// GEN-09: "at most once per item". The database itself refuses duplicates.
ReportSchema.index({ reporterId: 1, targetType: 1, targetId: 1 }, { unique: true });