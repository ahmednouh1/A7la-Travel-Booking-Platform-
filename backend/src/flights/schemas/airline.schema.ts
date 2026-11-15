import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type AirlineDocument = HydratedDocument<Airline>;

@Schema({ timestamps: true })
export class Airline {
  @Prop({ required: true, trim: true }) name: string;
  @Prop({ required: true, unique: true, uppercase: true, trim: true, index: true }) code: string;
  @Prop({ trim: true }) country?: string;
  @Prop({ trim: true }) description?: string;
  @Prop({ trim: true }) logoUrl?: string;
  @Prop({ type: Object, default: { checkedBaggageKg: 0, cabinBaggageKg: 0, extraBaggagePrice: 0 } })
  baggagePolicy: Record<string, unknown>;
  @Prop({ type: Object, default: { refundable: false, deadlineHours: 0, fee: 0 } })
  cancellationPolicy: Record<string, unknown>;
  @Prop({ default: true, index: true }) isActive: boolean;
}
export const AirlineSchema = SchemaFactory.createForClass(Airline);
