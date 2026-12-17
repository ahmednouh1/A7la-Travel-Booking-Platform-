import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type FlightBookingDocument = HydratedDocument<FlightBooking>;

export enum FlightBookingStatus {
  HELD = 'HELD',
  PENDING_PAYMENT = 'PENDING_PAYMENT',
  CONFIRMED = 'CONFIRMED',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
}

@Schema({ _id: false })
export class PassengerBaggage {
  @Prop({ type: Number, min: 0, default: 0 }) checkedBags: number;
  @Prop({ type: Number, min: 0, default: 1 }) cabinBags: number;
  @Prop({ type: Number, min: 0, default: 0 }) extraBaggageKg: number;
}
export const PassengerBaggageSchema = SchemaFactory.createForClass(PassengerBaggage);

@Schema({ _id: false })
export class FlightPassenger {
  @Prop({ required: true, trim: true }) firstName: string;
  @Prop({ required: true, trim: true }) lastName: string;
  @Prop({ required: true, enum: ['ADULT', 'CHILD', 'INFANT'] }) passengerType: string;
  @Prop({ required: true, type: Date }) dateOfBirth: Date;
  @Prop({ required: true, trim: true }) passportNumber: string;
  @Prop({ type: PassengerBaggageSchema, default: {} }) baggage: PassengerBaggage;
  // FLT-28 (optional): chosen seat, e.g. "12C"
  @Prop({ type: String, trim: true, uppercase: true }) seat?: string;
}
export const FlightPassengerSchema = SchemaFactory.createForClass(FlightPassenger);

@Schema({ timestamps: true })
export class FlightBooking {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true }) userId: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'Flight', required: true, index: true }) flightId: Types.ObjectId;
  @Prop({ required: true, trim: true }) cabinId: string;
  @Prop({ required: true, enum: ['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST'] }) cabin: string;
  @Prop({ type: [FlightPassengerSchema], default: [] }) passengers: FlightPassenger[];
  @Prop({ required: true, min: 1 }) passengerCount: number;
  @Prop({ required: true, min: 0 }) unitPrice: number;
  @Prop({ required: true, min: 0 }) agreedPrice: number;
  @Prop({ required: true, unique: true, index: true, trim: true }) bookingReference: string;
  @Prop({ required: true, enum: FlightBookingStatus, default: FlightBookingStatus.HELD, index: true }) status: FlightBookingStatus;
  @Prop({ type: Date, index: true }) holdExpiresAt?: Date;
  @Prop({ type: Date }) confirmedAt?: Date;
  @Prop({ type: Date }) cancelledAt?: Date;
  @Prop({ type: Number, min: 0, default: 0 }) refundAmount: number;
  @Prop({ type: Object }) cancellationPolicySnapshot?: Record<string, unknown>;
}
export const FlightBookingSchema = SchemaFactory.createForClass(FlightBooking);
FlightBookingSchema.index({ userId: 1, createdAt: -1 });
FlightBookingSchema.index({ status: 1, holdExpiresAt: 1 });
