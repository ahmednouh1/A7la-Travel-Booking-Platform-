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

  /**
   * Refunds `amount` of a booking to the traveler.
   * A booking can have several successful payments (the booking itself, and the price difference
   * of a flight change, FLT-27), and several refunds (a cheaper flight change, then a cancellation).
   * The amount is taken from the newest payments first, never more than what is still unrefunded.
   * `reason` makes the call idempotent: the same reason for the same booking refunds only once.
   * `paymentId` limits the refund to one payment (used when a paid change could not be applied).
   */
  async issueForBooking(
    type: BookingType,
    bookingId: string,
    amount: number,
    opts: { reason?: string; paymentId?: string } = {},
  ) {
    if (amount <= 0) {
      return null;
    }
    amount = Math.round(amount * 100) / 100;
    const reason = opts.reason ?? 'CANCELLATION';
    const existing = await this.refundModel
      .findOne({
        bookingType: type,
        bookingId: sameId(bookingId),
        // refunds made before reasons existed were all cancellations
        reason: reason === 'CANCELLATION' ? { $in: ['CANCELLATION', null] } : reason,
      })
      .exec();
    if (existing) {
      return existing;
    }

    const payments = await this.paymentModel
      .find({
        bookingType: type,
        bookingId: sameId(bookingId),
        status: PaymentStatus.SUCCEEDED,
        ...(opts.paymentId ? { _id: opts.paymentId } : {}),
      })
      .sort({ createdAt: -1 })
      .exec();
    if (!payments.length) {
      throw new NotFoundException('No successful payment found for this booking');
    }

    // How much of each payment is still refundable
    const parts: { payment: PaymentDocument; amount: number }[] = [];
    let left = amount;
    for (const payment of payments) {
      if (left <= 0) break;
      const refunded = await this.refundModel
        .find({ paymentId: payment._id, status: { $ne: RefundStatus.FAILED } })
        .select('amount')
        .lean();
      const already = refunded.reduce((sum, r) => sum + r.amount, 0);
      const available = Math.round((payment.amount - already) * 100) / 100;
      if (available <= 0) continue;
      const take = Math.min(available, left);
      parts.push({ payment, amount: take });
      left = Math.round((left - take) * 100) / 100;
    }
    if (left > 0) {
      throw new BadRequestException('Refund is more than the amount paid');
    }

    const refunds: RefundDocument[] = [];
    for (const part of parts) {
      const refund = await this.refundModel.create({
        userId: part.payment.userId,
        paymentId: part.payment._id,
        bookingType: type,
        bookingId: part.payment.bookingId,
        amount: part.amount,
        currency: part.payment.currency,
        status: RefundStatus.PENDING,
        reason,
      });
      try {
        const stripeRefund = await this.stripe.createRefund(
          part.payment.stripePaymentIntentId,
          part.amount,
        );
        refund.stripeRefundId = stripeRefund.id;
        refund.status = this.mapStatus(stripeRefund.status);
      } catch {
        refund.status = RefundStatus.FAILED;
      }
      await refund.save();
      refunds.push(refund);
    }

    const currency = parts[0].payment.currency;
    const status = refunds.some((r) => r.status === RefundStatus.FAILED)
      ? RefundStatus.FAILED
      : refunds.every((r) => r.status === RefundStatus.REFUNDED)
        ? RefundStatus.REFUNDED
        : RefundStatus.PENDING;
    await this.notifications.create(
      parts[0].payment.userId.toString(),
      'REFUND',
      `Your refund of ${amount.toFixed(2)} ${currency} is ${status.toLowerCase()}.`,
    );
    // Callers show one refund; when it was split over payments, report the total
    if (refunds.length === 1) return refunds[0];
    return { ...refunds[0].toObject(), amount, status, parts: refunds.length };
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