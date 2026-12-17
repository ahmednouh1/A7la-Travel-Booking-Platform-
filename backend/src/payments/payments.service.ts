import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  forwardRef,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import type Stripe from 'stripe';
import { NotificationsService } from '../notifications/notifications.service';
import { BookingAdapterService } from './booking-adapter.service';
import { BookingType } from './booking-type.enum';
import { CreatePaymentDto, TestCard } from './dto/create-payment.dto';
import { PoliciesService } from './policies.service';
import { RefundsService } from './refunds.service';
import { sameId } from './same-id';
import { Payment, PaymentDocument, PaymentPurpose, PaymentStatus } from './schemas/payment.schema';
import { FlightChangeService } from '../flight-bookings/change/flight-change.service';
import { PLATFORM_CURRENCY, StripeService } from './stripe.service';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectModel(Payment.name) private paymentModel: Model<PaymentDocument>,
    private stripe: StripeService,
    private bookings: BookingAdapterService,
    private policies: PoliciesService,
    private refunds: RefundsService,
    private notifications: NotificationsService,
    @Inject(forwardRef(() => FlightChangeService))
    private flightChanges: FlightChangeService,
  ) {}

  private toResponse(
    payment: PaymentDocument,
    clientSecret?: string | null,
    message?: string,
  ) {
    return {
      paymentId: payment._id.toString(),
      bookingType: payment.bookingType,
      bookingId: payment.bookingId.toString(),
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      purpose: payment.purpose ?? PaymentPurpose.BOOKING,
      clientSecret: clientSecret ?? undefined,
      message,
    };
  }

  private async findOwned(id: string, userId: string) {
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Invalid payment id');
    }
    const payment = await this.paymentModel.findOne({ _id: id, userId: sameId(userId) }).exec();
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }
    return payment;
  }

  private async applyTestCard(
    payment: PaymentDocument,
    intentId: string,
    testCard?: TestCard,
  ): Promise<string | undefined> {
    if (!testCard) {
      return undefined;
    }
    const method =
      testCard === TestCard.DECLINED ? 'pm_card_chargeDeclined' : 'pm_card_visa';
    try {
      await this.stripe.confirmWithTestCard(intentId, method);
      return 'Test card sent to Stripe. The booking is confirmed when the webhook arrives.';
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      payment.status = PaymentStatus.FAILED;
      await payment.save();
      return 'The test card was declined. You can retry before the hold expires.';
    }
  }

  async create(dto: CreatePaymentDto, userId: string) {
    const booking = await this.bookings.getPayableBooking(
      dto.bookingType,
      dto.bookingId,
      userId,
    );
    const accepted = await this.policies.hasAccepted(
      dto.bookingType,
      dto.bookingId,
      userId,
    );
    if (!accepted) {
      throw new ForbiddenException('Accept the policies before paying');
    }

    const existing = await this.paymentModel
      .findOne({
        bookingType: dto.bookingType,
        bookingId: sameId(dto.bookingId),
        userId: sameId(userId),
        status: { $in: [PaymentStatus.PENDING, PaymentStatus.FAILED] },
        purpose: { $ne: PaymentPurpose.FLIGHT_CHANGE },
      })
      .exec();
    if (existing) {
      return this.retry(existing._id.toString(), userId, dto.testCard);
    }

    const intent = await this.stripe.createPaymentIntent(
      booking.totalPrice,
      dto.bookingType,
      dto.bookingId,
      userId,
    );
    const payment = await this.paymentModel.create({
      userId: new Types.ObjectId(userId),
      bookingType: dto.bookingType,
      bookingId: new Types.ObjectId(dto.bookingId),
      stripePaymentIntentId: intent.id,
      amount: booking.totalPrice,
      currency: PLATFORM_CURRENCY,
      status: PaymentStatus.PENDING,
    });
    const message = await this.applyTestCard(payment, intent.id, dto.testCard);
    return this.toResponse(payment, intent.client_secret, message);
  }

  async retry(id: string, userId: string, testCard?: TestCard) {
    const payment = await this.findOwned(id, userId);
    if (payment.status === PaymentStatus.SUCCEEDED) {
      throw new ConflictException('This payment already succeeded');
    }
    if (payment.purpose === PaymentPurpose.FLIGHT_CHANGE) {
      return this.payFlightChange(payment.bookingId.toString(), userId, testCard);
    }
    const booking = await this.bookings.getPayableBooking(
      payment.bookingType as BookingType,
      payment.bookingId.toString(),
      userId,
    );

    let intent = await this.stripe.retrievePaymentIntent(
      payment.stripePaymentIntentId,
    );
    if (intent.status === 'succeeded') {
      throw new ConflictException('Payment received, the booking is being confirmed');
    }
    if (intent.status === 'canceled') {
      intent = await this.stripe.createPaymentIntent(
        booking.totalPrice,
        payment.bookingType,
        payment.bookingId.toString(),
        userId,
      );
      payment.stripePaymentIntentId = intent.id;
    }
    payment.status = PaymentStatus.PENDING;
    await payment.save();
    const message = await this.applyTestCard(payment, intent.id, testCard);
    return this.toResponse(payment, intent.client_secret, message);
  }

  /**
   * FLT-27 (optional): pay the price difference of a flight change that is waiting for payment.
   * The Stripe webhook completes the change; if it can no longer be applied the payment is refunded.
   */
  async payFlightChange(bookingId: string, userId: string, testCard?: TestCard) {
    const change = await this.flightChanges.getPayableChange(bookingId, userId);
    const paid = await this.paymentModel
      .findOne({ purpose: PaymentPurpose.FLIGHT_CHANGE, changeId: change.changeId, status: PaymentStatus.SUCCEEDED })
      .exec();
    if (paid) {
      throw new ConflictException('Payment received, the flight change is being completed');
    }

    let payment = await this.paymentModel
      .findOne({
        purpose: PaymentPurpose.FLIGHT_CHANGE,
        changeId: change.changeId,
        userId: sameId(userId),
        status: { $in: [PaymentStatus.PENDING, PaymentStatus.FAILED, PaymentStatus.CANCELLED] },
      })
      .exec();
    let intent: Stripe.PaymentIntent;
    if (payment) {
      intent = await this.stripe.retrievePaymentIntent(payment.stripePaymentIntentId);
      if (intent.status === 'succeeded') {
        throw new ConflictException('Payment received, the flight change is being completed');
      }
      if (intent.status === 'canceled') {
        intent = await this.stripe.createPaymentIntent(change.amount, BookingType.FLIGHT, bookingId, userId);
        payment.stripePaymentIntentId = intent.id;
      }
      payment.status = PaymentStatus.PENDING;
      await payment.save();
    } else {
      intent = await this.stripe.createPaymentIntent(change.amount, BookingType.FLIGHT, bookingId, userId);
      payment = await this.paymentModel.create({
        userId: new Types.ObjectId(userId),
        bookingType: BookingType.FLIGHT,
        bookingId: new Types.ObjectId(bookingId),
        stripePaymentIntentId: intent.id,
        amount: change.amount,
        currency: PLATFORM_CURRENCY,
        status: PaymentStatus.PENDING,
        purpose: PaymentPurpose.FLIGHT_CHANGE,
        changeId: change.changeId,
      });
    }
    const message = await this.applyTestCard(payment, intent.id, testCard);
    return this.toResponse(payment, intent.client_secret, message);
  }

  async findOne(id: string, userId: string) {
    const payment = await this.findOwned(id, userId);
    return this.toResponse(payment);
  }

  async handleWebhook(rawBody: Buffer | undefined, signature: string | undefined) {
    if (!rawBody || !signature) {
      throw new BadRequestException('Missing webhook body or signature');
    }
    let event: Stripe.Event;
    try {
      event = this.stripe.constructWebhookEvent(rawBody, signature);
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        throw error;
      }
      throw new BadRequestException('Invalid webhook signature');
    }

    const intent = event.data.object as Stripe.PaymentIntent;
    switch (event.type) {
      case 'payment_intent.succeeded':
        await this.onSucceeded(intent.id);
        break;
      case 'payment_intent.payment_failed':
        await this.onFailed(intent.id);
        break;
      case 'payment_intent.canceled':
        await this.onCanceled(intent.id);
        break;
      default:
        break;
    }
    return { received: true };
  }

  private async onSucceeded(intentId: string) {
    const payment = await this.paymentModel
      .findOneAndUpdate(
        {
          stripePaymentIntentId: intentId,
          status: { $ne: PaymentStatus.SUCCEEDED },
        },
        { status: PaymentStatus.SUCCEEDED },
        { new: true },
      )
      .exec();
    if (!payment) {
      return;
    }

    const type = payment.bookingType as BookingType;
    const bookingId = payment.bookingId.toString();
    const userId = payment.userId.toString();

    if (payment.purpose === PaymentPurpose.FLIGHT_CHANGE) {
      // FLT-27: the price difference is paid, move the booking to the new flight
      try {
        await this.flightChanges.applyPaidChange(bookingId, payment.changeId ?? '');
      } catch (error) {
        this.logger.error(`Could not apply flight change for ${bookingId}: ${String(error)}`);
        try {
          await this.refunds.issueForBooking(type, bookingId, payment.amount, {
            reason: `CHANGE_FAILED:${payment.changeId}`,
            paymentId: payment._id.toString(),
          });
          await this.notifications.create(
            userId,
            'PAYMENT_REFUNDED',
            'Your flight change could not be completed (the reservation expired), so the payment is refunded. Your booking stays on the original flight.',
          );
        } catch (refundError) {
          this.logger.error(`Refund failed for change of ${bookingId}: ${String(refundError)}`);
        }
      }
      return;
    }

    try {
      await this.bookings.confirm(type, bookingId);
      await this.notifications.create(
        userId,
        'BOOKING_CONFIRMED',
        `Your ${type} booking is confirmed.`,
      );
    } catch (error) {
      this.logger.error(`Could not confirm booking ${bookingId}: ${String(error)}`);
      try {
        await this.refunds.issueForBooking(type, bookingId, payment.amount);
        await this.notifications.create(
          userId,
          'PAYMENT_REFUNDED',
          'We could not confirm your booking, so your payment is being refunded.',
        );
      } catch (refundError) {
        this.logger.error(`Refund failed for ${bookingId}: ${String(refundError)}`);
      }
    }
  }

  private async onFailed(intentId: string) {
    const payment = await this.paymentModel
      .findOne({ stripePaymentIntentId: intentId })
      .exec();
    if (!payment || payment.status === PaymentStatus.SUCCEEDED) {
      return;
    }
    payment.status = PaymentStatus.FAILED;
    await payment.save();
    await this.notifications.create(
      payment.userId.toString(),
      'PAYMENT_FAILED',
      'Your payment failed. You can try again before the hold expires.',
    );
  }

  private async onCanceled(intentId: string) {
    const payment = await this.paymentModel
      .findOne({ stripePaymentIntentId: intentId })
      .exec();
    if (!payment || payment.status === PaymentStatus.SUCCEEDED) {
      return;
    }
    payment.status = PaymentStatus.CANCELLED;
    await payment.save();
  }
}