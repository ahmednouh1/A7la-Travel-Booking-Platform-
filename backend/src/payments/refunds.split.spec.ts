import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { BookingType } from './booking-type.enum';
import { RefundsService } from './refunds.service';
import { RefundStatus } from './schemas/refund.schema';

// FLT-27: a booking can have several payments and several refunds
describe('RefundsService.issueForBooking with several payments', () => {
  const bookingId = new Types.ObjectId();
  const userId = new Types.ObjectId();

  function setup(
    payments: { id: Types.ObjectId; amount: number }[],
    refunded: Record<string, number> = {},
    existing: unknown = null,
  ) {
    const created: any[] = [];
    const refundModel = {
      findOne: jest.fn(() => ({ exec: () => Promise.resolve(existing) })),
      find: jest.fn((filter: { paymentId: Types.ObjectId }) => ({
        select: () => ({
          lean: () =>
            Promise.resolve(
              refunded[String(filter.paymentId)]
                ? [{ amount: refunded[String(filter.paymentId)] }]
                : [],
            ),
        }),
      })),
      create: jest.fn((doc: Record<string, unknown>) => {
        const r = { ...doc, save: jest.fn(), toObject: () => ({ ...doc }) };
        created.push(r);
        return Promise.resolve(r);
      }),
    };
    const paymentModel = {
      find: jest.fn(() => ({
        sort: () => ({
          exec: () =>
            Promise.resolve(
              payments.map((p) => ({
                _id: p.id,
                amount: p.amount,
                userId,
                bookingId,
                currency: 'EGP',
                stripePaymentIntentId: `pi_${p.id}`,
              })),
            ),
        }),
      })),
    };
    const stripe = {
      createRefund: jest
        .fn()
        .mockResolvedValue({ id: `re_${Math.random()}`, status: 'succeeded' }),
    };
    const notifications = { create: jest.fn() };
    const service = new RefundsService(
      refundModel as any,
      paymentModel as any,
      stripe as any,
      notifications as any,
    );
    return { service, created, stripe, refundModel };
  }

  it('takes the amount from the newest payment first, then older ones', async () => {
    const newest = { id: new Types.ObjectId(), amount: 300 }; // paid price difference
    const original = { id: new Types.ObjectId(), amount: 1000 };
    const { service, created, stripe } = setup([newest, original]);
    const result: any = await service.issueForBooking(
      BookingType.FLIGHT,
      String(bookingId),
      1100,
    );
    expect(created.map((r) => r.amount)).toEqual([300, 800]);
    expect(stripe.createRefund).toHaveBeenCalledTimes(2);
    expect(result.amount).toBe(1100);
    expect(result.status).toBe(RefundStatus.REFUNDED);
  });

  it('only refunds what is still unrefunded on each payment', async () => {
    const original = { id: new Types.ObjectId(), amount: 1000 };
    // 200 already refunded by a cheaper flight change
    const { service, created } = setup([original], {
      [String(original.id)]: 200,
    });
    await service.issueForBooking(BookingType.FLIGHT, String(bookingId), 800);
    expect(created.map((r) => r.amount)).toEqual([800]);
    await expect(
      setup([original], { [String(original.id)]: 200 }).service.issueForBooking(
        BookingType.FLIGHT,
        String(bookingId),
        801,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('does not refund twice for the same reason', async () => {
    const existing = { amount: 50 };
    const { service, created } = setup(
      [{ id: new Types.ObjectId(), amount: 1000 }],
      {},
      existing,
    );
    await expect(
      service.issueForBooking(BookingType.FLIGHT, String(bookingId), 50, {
        reason: 'FLIGHT_CHANGE:x',
      }),
    ).resolves.toBe(existing);
    expect(created).toHaveLength(0);
  });

  it('keeps the reason on the refund record', async () => {
    const { service, created } = setup([
      { id: new Types.ObjectId(), amount: 1000 },
    ]);
    await service.issueForBooking(BookingType.FLIGHT, String(bookingId), 100, {
      reason: 'FLIGHT_CHANGE:abc',
    });
    expect(created[0].reason).toBe('FLIGHT_CHANGE:abc');
  });
});
