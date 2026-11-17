
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export enum RoomStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

export type RoomDocument = HydratedDocument<Room>;

@Schema({ timestamps: true })
export class Room {
  @Prop({ type: Types.ObjectId, required: true, ref: 'Hotel' })
  hotelId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  roomNumber: string;

  @Prop({ required: true, trim: true })
  roomType: string;

  @Prop({ required: true, min: 1 })
  capacity: number;

  @Prop({ required: true, min: 0 })
  pricePerNight: number;

  @Prop({ type: [String], default: [] })
  amenities: string[];

  @Prop({
    type: String,
    enum: RoomStatus,
    default: RoomStatus.ACTIVE,
  })
  status: RoomStatus;
}

export const RoomSchema = SchemaFactory.createForClass(Room);
