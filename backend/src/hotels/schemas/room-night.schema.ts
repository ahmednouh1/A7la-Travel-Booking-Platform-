
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export enum RoomNightStatus {
  AVAILABLE = 'AVAILABLE',
  HELD = 'HELD',
  BOOKED = 'BOOKED',
  BLOCKED = 'BLOCKED',
}

export type RoomNightDocument = HydratedDocument<RoomNight>;

@Schema({ timestamps: true })
export class RoomNight {
  @Prop({
    type: Types.ObjectId,
    required: true,
    ref: 'Room',
  })
  roomId: Types.ObjectId;

  @Prop({
    type: Date,
    required: true,
  })
  date: Date;

  @Prop({
    type: String,
    enum: RoomNightStatus,
    default: RoomNightStatus.AVAILABLE,
  })
  status: RoomNightStatus;

  @Prop({
    type: Number,
    min: 0,
  })
  pricePerNight?: number;

  // Booking that temporarily holds this room-night
  @Prop({
    type: Types.ObjectId,
    ref: 'HotelBooking',
    required: false,
  })
  holdBookingId?: Types.ObjectId;

  // When the temporary hold expires
  @Prop({
    type: Date,
    required: false,
  })
  holdExpiresAt?: Date;
}

export const RoomNightSchema =
  SchemaFactory.createForClass(RoomNight);

RoomNightSchema.index(
  { roomId: 1, date: 1 },
  { unique: true },
);
