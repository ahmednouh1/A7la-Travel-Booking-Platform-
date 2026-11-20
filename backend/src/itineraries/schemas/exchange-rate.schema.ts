import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true })
export class ExchangeRate {
  @Prop({ required: true, unique: true }) base: string;
  @Prop({ type: Object, required: true }) rates: Record<string, number>;
  @Prop({ required: true }) fetchedAt: Date;
}
export const ExchangeRateSchema = SchemaFactory.createForClass(ExchangeRate);