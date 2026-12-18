
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export enum HotelBookingStatus {
  PENDING_PAYMENT = 'PENDING_PAYMENT',
  CONFIRMED = 'CONFIRMED',
  CANCELLED = 'CANCELLED',
  FAILED = 'FAILED',
  EXPIRED = 'EXPIRED',
}

export enum HotelPaymentStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED',
}

export type HotelBookingDocument =
  HydratedDocument<HotelBooking>;

@Schema({ _id: false })
export class BookedRoom {
  @Prop({
    type: Types.ObjectId,
    required: true,
    ref: 'Room',
  })
  roomId: Types.ObjectId;

  @Prop({ required: true })
  roomNumber: string;

  @Prop({
    type: [Number],
    required: true,
  })
  nightlyPrices: number[];

  @Prop({
    type: Number,
    required: true,
    min: 0,
  })
  totalPrice: number;
}

export const BookedRoomSchema =
  SchemaFactory.createForClass(BookedRoom);

@Schema({ timestamps: true })
export class HotelBooking {
  @Prop({
    type: Types.ObjectId,
    required: true,
    ref: 'User',
  })
  userId: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    required: true,
    ref: 'Hotel',
  })
  hotelId: Types.ObjectId;

  @Prop({
    type: [BookedRoomSchema],
    required: true,
    validate: {
      validator: (rooms: BookedRoom[]) => rooms.length > 0,
      message: 'A booking must contain at least one room',
    },
  })
  rooms: BookedRoom[];

  @Prop({
    type: Date,
    required: true,
  })
  checkIn: Date;

  @Prop({
    type: Date,
    required: true,
  })
  checkOut: Date;

  @Prop({
    type: Number,
    required: true,
    min: 1,
  })
  guests: number;

  @Prop({
    type: Number,
    required: true,
    min: 0,
  })
  totalPrice: number;

  @Prop({
    type: String,
    enum: HotelBookingStatus,
    default: HotelBookingStatus.PENDING_PAYMENT,
  })
  bookingStatus: HotelBookingStatus;

  @Prop({
    type: String,
    enum: HotelPaymentStatus,
    default: HotelPaymentStatus.PENDING,
  })
  paymentStatus: HotelPaymentStatus;

  @Prop({
    type: Types.ObjectId,
    ref: 'Payment',
    required: false,
  })
  paymentId?: Types.ObjectId;


  @Prop({ type: Date, required: false })
  holdExpiresAt?: Date;


  @Prop({
    type: Date,
    required: false,
  })
  cancelledAt?: Date;

  @Prop({
    type: String,
    required: false,
  })
  cancellationReason?: string;

  // Cancellation of a CONFIRMED booking: refund by days before check-in (hotel-refund.ts)
  @Prop({ type: Number, default: 0, min: 0 })
  refundAmount?: number;

  @Prop({ type: Number, default: 0, min: 0, max: 100 })
  refundPercent?: number;
}

export const HotelBookingSchema =
  SchemaFactory.createForClass(HotelBooking);
