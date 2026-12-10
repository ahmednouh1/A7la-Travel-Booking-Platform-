import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { BudgetCategory, DAY_MS } from '../itineraries.constants';

@Schema()
export class ActivityImage {
  _id: Types.ObjectId;
  @Prop({ required: true }) url: string;
}
const ActivityImageSchema = SchemaFactory.createForClass(ActivityImage);

@Schema()
export class Activity {
  _id: Types.ObjectId;
  @Prop({ required: true, trim: true }) title: string;
  @Prop() description?: string;
  @Prop() location?: string;
  @Prop() startTime?: string;
  @Prop() endTime?: string;
  @Prop({ type: [ActivityImageSchema], default: [] }) images: ActivityImage[];
}
const ActivitySchema = SchemaFactory.createForClass(Activity);

@Schema()
export class BudgetEntry {
  _id: Types.ObjectId;
  @Prop({ type: String, required: true, enum: Object.values(BudgetCategory) }) category: BudgetCategory;
  @Prop({ required: true, min: 0 }) amount: number;
  @Prop({ required: true, uppercase: true }) currency: string;
  @Prop() description?: string;
}
const BudgetEntrySchema = SchemaFactory.createForClass(BudgetEntry);

@Schema()
export class Day {
  _id: Types.ObjectId;
  @Prop({ required: true }) dayNumber: number; // derived, never typed by a user
  @Prop({ required: true }) date: Date;        // derived, never typed by a user
  @Prop({ required: true, trim: true }) city: string;
  @Prop() notes?: string;
  @Prop({ type: [ActivitySchema], default: [] }) activities: Activity[];
  @Prop({ type: [BudgetEntrySchema], default: [] }) budgets: BudgetEntry[];
}
const DaySchema = SchemaFactory.createForClass(Day);

@Schema({ timestamps: true })
export class Itinerary {
  _id: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true }) owner: Types.ObjectId;
  @Prop({ required: true, trim: true }) title: string;
  @Prop({ required: true, trim: true }) country: string;
  @Prop({ required: true }) startDate: Date;
  @Prop({ default: false }) isPublic: boolean;
  @Prop({ type: [DaySchema], default: [] }) days: Types.DocumentArray<Day>;
  // Attribution (ITN-21): only filled on clones
  @Prop({ type: Types.ObjectId, ref: 'Itinerary', default: null }) clonedFrom: Types.ObjectId | null;
  @Prop({ type: Types.ObjectId, ref: 'User', default: null }) originalAuthor: Types.ObjectId | null;
  @Prop({
    type: [{
      bookingType: { type: String, enum: ['flight', 'hotel'], required: true },
      bookingId: { type: Types.ObjectId, required: true },
      dayId: { type: Types.ObjectId, required: false },
    }],
    default: [],
  }) bookings: { bookingType: 'flight' | 'hotel'; bookingId: Types.ObjectId; dayId?: Types.ObjectId }[];
}

export type ItineraryDocument = HydratedDocument<Itinerary>;
export const ItinerarySchema = SchemaFactory.createForClass(Itinerary);
ItinerarySchema.index({ isPublic: 1, updatedAt: -1 });

/**
 * Runs before every save: day numbers and dates come from the day's POSITION
 * and the start date. Add, delete, reorder or change startDate and this keeps
 * everything consistent, so no endpoint can forget to do it.
 */
ItinerarySchema.pre('validate', async function (this: ItineraryDocument) {
  this.days.forEach((day, index) => {
    day.dayNumber = index + 1;
    day.date = new Date(this.startDate.getTime() + index * DAY_MS);
  });
});