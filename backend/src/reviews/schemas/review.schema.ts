import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

// HTL-26 (optional): the hotel moderator's public answer to a review
@Schema({ _id: false })
export class ReviewReply {
  @Prop({ type: String, required: true, trim: true, maxlength: 1000 })
  text: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  moderatorId: Types.ObjectId;

  @Prop({ type: Date, required: true })
  repliedAt: Date;
}
const ReviewReplySchema = SchemaFactory.createForClass(ReviewReply);

export type ReviewDocument = HydratedDocument<Review>;

@Schema({ timestamps: true })
export class Review {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Hotel', required: true, index: true })
  hotelId: Types.ObjectId;

  // One review per completed booking
  @Prop({ type: Types.ObjectId, ref: 'HotelBooking', required: true, unique: true })
  bookingId: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 1, max: 5 })
  rating: number;

  @Prop({ type: String, trim: true, maxlength: 1000, default: '' })
  comment: string;

  // Can be set by moderation (reports) to hide a review from the public list
  @Prop({ type: Boolean, default: false })
  hidden: boolean;

  @Prop({ type: ReviewReplySchema, default: null })
  reply: ReviewReply | null;
}

export const ReviewSchema = SchemaFactory.createForClass(Review);
