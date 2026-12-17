import { NotificationsModule } from '../notifications/notifications.module';
import { forwardRef, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FlightsModule } from '../flights/flights.module';
import { PaymentsModule } from '../payments/payments.module';
import { FlightBooking, FlightBookingSchema } from './schemas/flight-booking.schema';
import { FlightBookingsController } from './flight-bookings.controller';
import { FlightBookingsService } from './flight-bookings.service';
import { FlightSeat, FlightSeatSchema } from './seats/flight-seat.schema';
import { FlightSeatsService } from './seats/flight-seats.service';
import { FlightChangeService } from './change/flight-change.service';

@Module({
  imports: [
    FlightsModule,
    NotificationsModule,
    forwardRef(() => PaymentsModule),
    MongooseModule.forFeature([
      { name: FlightBooking.name, schema: FlightBookingSchema },
      { name: FlightSeat.name, schema: FlightSeatSchema }, // FLT-28
    ]),
  ],
  controllers: [FlightBookingsController],
  providers: [FlightBookingsService, FlightSeatsService, FlightChangeService],
  exports: [FlightBookingsService, FlightChangeService, MongooseModule],
})
export class FlightBookingsModule {}
