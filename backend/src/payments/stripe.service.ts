import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';

export const PLATFORM_CURRENCY = 'USD';

@Injectable()
export class StripeService {
  private client?: Stripe;

  constructor(private config: ConfigService) {}

  private get stripe(): Stripe {
    if (!this.client) {
      const key =
        this.config.get<string>('STRIPE_SECRET_KEY') ??
        this.config.get<string>('STRIP_SECRET_KEY');
      if (!key) {
        throw new ServiceUnavailableException('Stripe is not configured');
      }
      this.client = new Stripe(key);
    }
    return this.client;
  }

  toMinorUnits(amount: number): number {
    return Math.round(amount * 100);
  }

  async createPaymentIntent(
    amount: number,
    bookingType: string,
    bookingId: string,
    userId: string,
  ): Promise<Stripe.PaymentIntent> {
    return this.stripe.paymentIntents.create({
      amount: this.toMinorUnits(amount),
      currency: PLATFORM_CURRENCY.toLowerCase(),
      automatic_payment_methods: { enabled: true },
      metadata: { bookingType, bookingId, userId },
    });
  }

  async retrievePaymentIntent(
    paymentIntentId: string,
  ): Promise<Stripe.PaymentIntent> {
    return this.stripe.paymentIntents.retrieve(paymentIntentId);
  }

  async cancelPaymentIntent(
    paymentIntentId: string,
  ): Promise<Stripe.PaymentIntent> {
    return this.stripe.paymentIntents.cancel(paymentIntentId);
  }

  async createRefund(
    paymentIntentId: string,
    amount: number,
  ): Promise<Stripe.Refund> {
    return this.stripe.refunds.create({
      payment_intent: paymentIntentId,
      amount: this.toMinorUnits(amount),
    });
  }

  constructWebhookEvent(rawBody: Buffer, signature: string): Stripe.Event {
    const secret = this.config.get<string>('STRIPE_WEBHOOK_SECRET');
    if (!secret) {
      throw new ServiceUnavailableException('Stripe webhook is not configured');
    }
    return this.stripe.webhooks.constructEvent(rawBody, signature, secret);
  }
}