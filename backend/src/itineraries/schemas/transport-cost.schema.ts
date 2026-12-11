import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { TransportMode } from '../itineraries.constants';

@Schema({ timestamps: true })
export class TransportCost {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Itinerary', required: true, index: true }) itineraryId: Types.ObjectId;
  @Prop({ required: true, trim: true }) fromCity: string;
  @Prop({ required: true, trim: true }) toCity: string;
  @Prop({ type: String, enum: Object.values(TransportMode), default: TransportMode.OTHER }) mode: TransportMode;
  @Prop({ required: true, min: 0 }) amount: number;
  @Prop({ required: true, uppercase: true }) currency: string;
  @Prop() notes?: string;
}
export type TransportCostDocument = HydratedDocument<TransportCost>;
export const TransportCostSchema = SchemaFactory.createForClass(TransportCost);