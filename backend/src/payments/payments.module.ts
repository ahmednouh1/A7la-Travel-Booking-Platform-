import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HotelsModule } from '../hotels/hotels.module';
import {
  HotelBooking,
  HotelBookingSchema,
} from '../hotels/schemas/hotel-booking.schema';
import { NotificationsModule } from '../notifications/notifications.module';
import { BookingAdapterService } from './booking-adapter.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PoliciesController } from './policies.controller';
import { PoliciesService } from './policies.service';
import { RefundsController } from './refunds.controller';
import { RefundsService } from './refunds.service';
import { Payment, PaymentSchema } from './schemas/payment.schema';
import {
  PolicyAcceptance,
  PolicyAcceptanceSchema,
} from './schemas/policy-acceptance.schema';
import { Refund, RefundSchema } from './schemas/refund.schema';
import { StripeService } from './stripe.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Payment.name, schema: PaymentSchema },
      { name: Refund.name, schema: RefundSchema },
      { name: PolicyAcceptance.name, schema: PolicyAcceptanceSchema },
      { name: HotelBooking.name, schema: HotelBookingSchema },
    ]),
    HotelsModule,
    NotificationsModule,
  ],
  controllers: [PaymentsController, PoliciesController, RefundsController],
  providers: [
    PaymentsService,
    PoliciesService,
    RefundsService,
    BookingAdapterService,
    StripeService,
  ],
  exports: [RefundsService],
})
export class PaymentsModule {}