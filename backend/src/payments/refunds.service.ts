import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { NotificationsService } from '../notifications/notifications.service';
import { BookingType } from './booking-type.enum';
import { Payment, PaymentDocument, PaymentStatus } from './schemas/payment.schema';
import { Refund, RefundDocument, RefundStatus } from './schemas/refund.schema';
import { StripeService } from './stripe.service';
import { sameId } from './same-id';

@Injectable()
export class RefundsService {
  constructor(
    @InjectModel(Refund.name) private refundModel: Model<RefundDocument>,
    @InjectModel(Payment.name) private paymentModel: Model<PaymentDocument>,
    private stripe: StripeService,
    private notifications: NotificationsService,
  ) {}

  private mapStatus(status: string | null): RefundStatus {
    if (status === 'succeeded') {
      return RefundStatus.REFUNDED;
    }
    if (status === 'failed' || status === 'canceled') {
      return RefundStatus.FAILED;
    }
    return RefundStatus.PENDING;
  }

  async issueForBooking(type: BookingType, bookingId: string, amount: number) {
    if (amount <= 0) {
      return null;
    }
    const payment = await this.paymentModel
      .findOne({ bookingType: type, bookingId: sameId(bookingId), status: PaymentStatus.SUCCEEDED })
      .exec();
    if (!payment) {
      throw new NotFoundException('No successful payment found for this booking');
    }
    if (amount > payment.amount) {
      throw new BadRequestException('Refund is more than the amount paid');
    }
    const existing = await this.refundModel
      .findOne({ paymentId: payment._id })
      .exec();
    if (existing) {
      return existing;
    }

    const refund = await this.refundModel.create({
      userId: payment.userId,
      paymentId: payment._id,
      bookingType: type,
      bookingId: payment.bookingId,
      amount,
      currency: payment.currency,
      status: RefundStatus.PENDING,
    });

    try {
      const stripeRefund = await this.stripe.createRefund(
        payment.stripePaymentIntentId,
        amount,
      );
      refund.stripeRefundId = stripeRefund.id;
      refund.status = this.mapStatus(stripeRefund.status);
    } catch {
      refund.status = RefundStatus.FAILED;
    }
    await refund.save();

    await this.notifications.create(
      payment.userId.toString(),
      'REFUND',
      `Your refund of ${amount.toFixed(2)} ${payment.currency} is ${refund.status.toLowerCase()}.`,
    );
    return refund;
  }

  async findOne(id: string, userId: string) {
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Invalid refund id');
    }
    const refund = await this.refundModel.findOne({ _id: id, userId: sameId(userId) }).exec();
    if (!refund) {
      throw new NotFoundException('Refund not found');
    }
    return refund;
  }
}