import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export enum FavouriteType {
  FLIGHT = 'FLIGHT',
  HOTEL = 'HOTEL',
  ITINERARY = 'ITINERARY',
  POST = 'POST',
}

export type FavouriteDocument = HydratedDocument<Favourite>;

// Bonus: a traveler saves flights, hotels, public itineraries and blog posts to look at later.
@Schema({ timestamps: true })
export class Favourite {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true }) userId: Types.ObjectId;
  @Prop({ type: String, enum: FavouriteType, required: true }) targetType: FavouriteType;
  @Prop({ type: Types.ObjectId, required: true }) targetId: Types.ObjectId;
}

export const FavouriteSchema = SchemaFactory.createForClass(Favourite);
// A user can save the same item only once
FavouriteSchema.index({ userId: 1, targetType: 1, targetId: 1 }, { unique: true });
FavouriteSchema.index({ userId: 1, createdAt: -1 });
