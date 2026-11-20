import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Model } from 'mongoose';
import { BookingAdapterService } from './booking-adapter.service';
import { BookingType } from './booking-type.enum';
import { Payment, PaymentDocument, PaymentStatus } from './schemas/payment.schema';
import { StripeService } from './stripe.service';

@Injectable()
export class PaymentExpiryService {
  private readonly logger = new Logger(PaymentExpiryService.name);
  private running = false;

  constructor(
    @InjectModel(Payment.name) private paymentModel: Model<PaymentDocument>,
    private stripe: StripeService,
    private bookings: BookingAdapterService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async cancelExpiredPayments() {
    if (this.running) {
      return;
    }
    this.running = true;
    try {
      const open = await this.paymentModel
        .find({ status: { $in: [PaymentStatus.PENDING, PaymentStatus.FAILED] } })
        .limit(100)
        .exec();

      for (const payment of open) {
        try {
          const holdOver = await this.bookings.isHoldOver(
            payment.bookingType as BookingType,
            payment.bookingId.toString(),
          );
          if (!holdOver) {
            continue;
          }
          const intent = await this.stripe.retrievePaymentIntent(
            payment.stripePaymentIntentId,
          );
          if (intent.status === 'succeeded') {
            continue;
          }
          if (intent.status !== 'canceled') {
            await this.stripe.cancelPaymentIntent(payment.stripePaymentIntentId);
          }
          payment.status = PaymentStatus.CANCELLED;
          await payment.save();
        } catch (error) {
          this.logger.warn(
            `Could not cancel expired payment ${payment._id.toString()}: ${String(error)}`,
          );
        }
      }
    } finally {
      this.running = false;
    }
  }
}