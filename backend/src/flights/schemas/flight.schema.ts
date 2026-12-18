import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type FlightDocument = HydratedDocument<Flight>;

@Schema({ _id: true })
export class CabinInventory {
  @Prop({ required: true, trim: true }) cabinId: string;
  @Prop({ required: true, enum: ['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST'] }) cabin: string;
  @Prop({ required: true, min: 0 }) price: number;
  @Prop({ required: true, min: 0 }) totalSeats: number;
  @Prop({ required: true, min: 0 }) availableSeats: number;
}
export const CabinInventorySchema = SchemaFactory.createForClass(CabinInventory);

@Schema({ timestamps: true })
export class Flight {
  @Prop({ type: Types.ObjectId, ref: 'Airline', required: true, index: true }) airlineId: Types.ObjectId;
  @Prop({ required: true, trim: true, index: true }) flightNumber: string;
  @Prop({ required: true, trim: true, uppercase: true, index: true }) departureAirportCode: string;
  @Prop({ required: true, trim: true, uppercase: true, index: true }) arrivalAirportCode: string;
  @Prop({ required: true, type: Date, index: true }) departureAt: Date;
  @Prop({ required: true, type: Date, index: true }) arrivalAt: Date;
  @Prop({ type: [CabinInventorySchema], default: [] }) cabins: CabinInventory[];
  @Prop({ type: String, enum: ['SCHEDULED', 'DELAYED', 'CANCELLED'], default: 'SCHEDULED', index: true }) status: string;
  // Internal write-conflict counter used to serialize overlapping passport reservation checks.
  @Prop({ type: Number, default: 0, select: false }) passportReservationVersion?: number;
  @Prop({ trim: true }) aircraft?: string;
}
export const FlightSchema = SchemaFactory.createForClass(Flight);
FlightSchema.index({ departureAirportCode: 1, arrivalAirportCode: 1, departureAt: 1, status: 1 });
