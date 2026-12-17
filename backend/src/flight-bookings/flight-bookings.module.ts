import { NotificationsModule } from '../notifications/notifications.module';
import { forwardRef, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FlightsModule } from '../flights/flights.module';
import { PaymentsModule } from '../payments/payments.module';
import { FlightBooking, FlightBookingSchema } from './schemas/flight-booking.schema';
import { FlightBookingsController } from './flight-bookings.controller';
import { FlightBookingsService } from './flight-bookings.service';

@Module({
  imports: [
    FlightsModule,
    NotificationsModule,
    forwardRef(() => PaymentsModule),
    MongooseModule.forFeature([{ name: FlightBooking.name, schema: FlightBookingSchema }]),
  ],
  controllers: [FlightBookingsController],
  providers: [FlightBookingsService],
  exports: [FlightBookingsService, MongooseModule],
})
export class FlightBookingsModule {}
