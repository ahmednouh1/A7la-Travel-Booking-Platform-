import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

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
}

export const ReviewSchema = SchemaFactory.createForClass(Review);
