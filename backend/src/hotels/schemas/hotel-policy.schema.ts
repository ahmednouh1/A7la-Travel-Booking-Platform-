
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type HotelPolicyDocument = HydratedDocument<HotelPolicy>;

@Schema({ timestamps: true })
export class HotelPolicy {
  @Prop({
    type: Types.ObjectId,
    required: true,
    ref: 'Hotel',
    unique: true,
  })
  hotelId: Types.ObjectId;

  @Prop({
    required: true,
    default: '14:00',
  })
  checkInTime: string;

  @Prop({
    required: true,
    default: '12:00',
  })
  checkOutTime: string;

  @Prop({
    required: true,
    default: 'Free cancellation up to 24 hours before check-in.',
  })
  cancellationPolicy: string;

  @Prop({
    required: true,
    default: 'Refunds are subject to the cancellation policy.',
  })
  refundPolicy: string;

  @Prop({
    type: [String],
    default: [],
  })
  houseRules: string[];
}

export const HotelPolicySchema =
  SchemaFactory.createForClass(HotelPolicy);
