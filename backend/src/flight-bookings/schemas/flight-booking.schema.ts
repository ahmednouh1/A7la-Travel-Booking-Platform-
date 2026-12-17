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

/** FLT-27 (optional): a flight change waiting for the price difference to be paid. Seats are reserved. */
@Schema({ _id: false })
export class PendingFlightChange {
  @Prop({ required: true }) changeId: string;
  @Prop({ type: Types.ObjectId, ref: 'Flight', required: true }) flightId: Types.ObjectId;
  @Prop({ required: true }) cabinId: string;
  @Prop({ required: true }) cabin: string;
  @Prop({ required: true, min: 0 }) unitPrice: number;
  @Prop({ required: true, min: 0 }) newAgreedPrice: number;
  @Prop({ required: true }) priceDifference: number;
  @Prop({ type: Date, required: true }) expiresAt: Date;
}
export const PendingFlightChangeSchema = SchemaFactory.createForClass(PendingFlightChange);

/** FLT-27: one completed change, kept for the traveler and the airline. */
@Schema({ _id: false })
export class FlightChangeRecord {
  @Prop({ required: true }) changeId: string;
  @Prop({ type: Types.ObjectId, ref: 'Flight', required: true }) fromFlightId: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'Flight', required: true }) toFlightId: Types.ObjectId;
  @Prop({ required: true }) priceDifference: number;
  @Prop({ type: Date, required: true }) changedAt: Date;
}
export const FlightChangeRecordSchema = SchemaFactory.createForClass(FlightChangeRecord);

@Schema({ timestamps: true })
export class FlightBooking {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true }) userId: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'Flight', required: true, index: true }) flightId: Types.ObjectId;
  @Prop({ required: true, trim: true }) cabinId: string;
  @Prop({ required: true, enum: ['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST'] }) cabin: string;
  @Prop({ type: [FlightPassengerSchema], default: [] }) passengers: FlightPassenger[];
  @Prop({ required: true, min: 1 }) passengerCount: number;
  @Prop({ required: true, min: 0 }) unitPrice: number;
  /** Extra checked-bag fees chosen with the passenger details (FLT-21 summary). agreedPrice = unitPrice x passengerCount + baggageFee. */
  @Prop({ type: Number, min: 0, default: 0 }) baggageFee: number;
  @Prop({ required: true, min: 0 }) agreedPrice: number;
  @Prop({ required: true, unique: true, index: true, trim: true }) bookingReference: string;
  @Prop({ required: true, enum: FlightBookingStatus, default: FlightBookingStatus.HELD, index: true }) status: FlightBookingStatus;
  @Prop({ type: Date, index: true }) holdExpiresAt?: Date;
  @Prop({ type: Date }) confirmedAt?: Date;
  @Prop({ type: Date }) cancelledAt?: Date;
  @Prop({ type: Number, min: 0, default: 0 }) refundAmount: number;
  @Prop({ type: Object }) cancellationPolicySnapshot?: Record<string, unknown>;
  @Prop({ type: PendingFlightChangeSchema, default: null }) pendingChange?: PendingFlightChange | null;
  @Prop({ type: [FlightChangeRecordSchema], default: [] }) changeHistory: FlightChangeRecord[];
}
export const FlightBookingSchema = SchemaFactory.createForClass(FlightBooking);
FlightBookingSchema.index({ userId: 1, createdAt: -1 });
FlightBookingSchema.index({ status: 1, holdExpiresAt: 1 });
// One live (unpaid) hold per traveler per flight: stops the same account grabbing seats twice, even in parallel requests.
FlightBookingSchema.index(
  { userId: 1, flightId: 1 },
  {
    unique: true,
    name: 'one_live_hold_per_user_flight',
    partialFilterExpression: { status: { $in: [FlightBookingStatus.HELD, FlightBookingStatus.PENDING_PAYMENT] } },
  },
);
FlightBookingSchema.index({ 'pendingChange.expiresAt': 1 }, { sparse: true }); // FLT-27 expiry job
