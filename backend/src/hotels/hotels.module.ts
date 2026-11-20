
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { Hotel, HotelSchema } from './schemas/hotel.schema';
import { Room, RoomSchema } from './schemas/room.schema';
import {
  RoomNight,
  RoomNightSchema,
} from './schemas/room-night.schema';
import {
  HotelPolicy,
  HotelPolicySchema,
} from './schemas/hotel-policy.schema';
import {
  HotelBooking,
  HotelBookingSchema,
} from './schemas/hotel-booking.schema';

import { HotelsService } from './hotels.service';
import { HotelsController } from './hotels.controller';
import { HotelBookingsController } from './hotel-bookings.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Hotel.name, schema: HotelSchema },
      { name: Room.name, schema: RoomSchema },
      { name: RoomNight.name, schema: RoomNightSchema },
      { name: HotelPolicy.name, schema: HotelPolicySchema },
      { name: HotelBooking.name, schema: HotelBookingSchema },
    ]),
  ],
  controllers: [HotelsController, HotelBookingsController],
  providers: [HotelsService],
  exports: [HotelsService, MongooseModule],
})
export class HotelsModule {}
