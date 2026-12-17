import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type FlightSeatDocument = HydratedDocument<FlightSeat>;

/**
 * FLT-28 (optional): one chosen seat on one flight.
 * The unique index { flightId, seat } is what makes seat selection concurrency-safe:
 * two travelers clicking the same seat at the same time cannot both get it.
 */
@Schema({ timestamps: true })
export class FlightSeat {
  @Prop({ type: Types.ObjectId, ref: 'Flight', required: true })
  flightId: Types.ObjectId;
  @Prop({ required: true, trim: true, uppercase: true }) seat: string;
  @Prop({
    type: Types.ObjectId,
    ref: 'FlightBooking',
    required: true,
    index: true,
  })
  bookingId: Types.ObjectId;
  @Prop({ required: true, min: 0 }) passengerIndex: number;
}
export const FlightSeatSchema = SchemaFactory.createForClass(FlightSeat);
FlightSeatSchema.index({ flightId: 1, seat: 1 }, { unique: true });
