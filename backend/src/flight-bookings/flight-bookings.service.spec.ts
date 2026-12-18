import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { FlightBookingsService } from './flight-bookings.service';
import { FlightBookingStatus } from './schemas/flight-booking.schema';

describe('FlightBookingsService', () => {
  const userId = '64f000000000000000000001';
  const bookingId = '64f000000000000000000002';
  const expectedUserId = { $in: [userId, expect.any(Types.ObjectId)] };

  let service: FlightBookingsService;
  let bookings: { findOneAndUpdate: jest.Mock; findOne: jest.Mock };
  let refunds: { issueForBooking: jest.Mock };

  beforeEach(() => {
    bookings = { findOneAndUpdate: jest.fn(), findOne: jest.fn() };
    refunds = { issueForBooking: jest.fn() };
    service = new FlightBookingsService(bookings as any, {} as any, {} as any, {} as any, refunds as any);
  });

  it.each([0, -1, 1.5, 10])('rejects invalid hold passenger counts before opening a transaction (%s)', async (passengerCount) => {
    await expect(
      service.createHold(
        { flightId: '64f000000000000000000001', cabinId: 'ECONOMY-01', passengerCount } as any,
        { userId } as any,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects more than nine passenger details before opening a transaction', async () => {
    const passengers = Array.from({ length: 10 }, () => ({
      firstName: 'Alex',
      lastName: 'Smith',
      passengerType: 'ADULT',
      dateOfBirth: '1990-01-01',
      passportNumber: 'A1234567',
    }));
    await expect(
      service.createBooking({ holdId: bookingId, passengers } as any, { userId } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('confirms only a pending-payment booking with an active hold', async () => {
    const confirmedBooking = { _id: bookingId, status: FlightBookingStatus.CONFIRMED };
    bookings.findOneAndUpdate.mockResolvedValue(confirmedBooking);
    const result = await service.confirm(bookingId);
    expect(bookings.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: bookingId, status: FlightBookingStatus.PENDING_PAYMENT, holdExpiresAt: { $gt: expect.any(Date) } },
      { $set: { status: FlightBookingStatus.CONFIRMED, confirmedAt: expect.any(Date) }, $unset: { holdExpiresAt: 1 } },
      { new: true },
    );
    expect(result).toBe(confirmedBooking);
  });

  it('rejects confirmation when the booking is not awaiting payment or its hold expired', async () => {
    bookings.findOneAndUpdate.mockResolvedValue(null);
    await expect(service.confirm(bookingId)).rejects.toThrow('Booking is not awaiting payment or its hold has expired');
  });

  it('returns a booking only when it belongs to the requesting user', async () => {
    const ownedBooking = { _id: bookingId, userId };
    const query = { populate: jest.fn().mockReturnThis(), lean: jest.fn().mockResolvedValue(ownedBooking) };
    bookings.findOne.mockReturnValue(query);
    const result = await service.getBooking(bookingId, userId);
    expect(bookings.findOne).toHaveBeenCalledWith({ _id: bookingId, userId: expectedUserId });
    expect(query.populate).toHaveBeenCalledWith('flightId');
    expect(result).toBe(ownedBooking);
  });

  it('does not expose another user booking', async () => {
    const query = { populate: jest.fn().mockReturnThis(), lean: jest.fn().mockResolvedValue(null) };
    bookings.findOne.mockReturnValue(query);
    await expect(service.getBooking(bookingId, userId)).rejects.toBeInstanceOf(NotFoundException);
    expect(bookings.findOne).toHaveBeenCalledWith({ _id: bookingId, userId: expectedUserId });
  });

  it('rejects an e-ticket request unless a confirmed booking belongs to the user', async () => {
    const query = { populate: jest.fn().mockReturnThis(), lean: jest.fn().mockResolvedValue(null) };
    bookings.findOne.mockReturnValue(query);
    await expect(service.getETicket(bookingId, userId)).rejects.toBeInstanceOf(NotFoundException);
    expect(bookings.findOne).toHaveBeenCalledWith({ _id: bookingId, userId: expectedUserId, status: FlightBookingStatus.CONFIRMED });
  });

  it('issues the calculated refund after a confirmed booking is cancelled', async () => {
    const cancelled = { _id: bookingId, status: FlightBookingStatus.CANCELLED, refundAmount: 125, toObject: () => ({ _id: bookingId, status: FlightBookingStatus.CANCELLED, refundAmount: 125 }) };
    bookings.findOne.mockResolvedValue({ _id: bookingId, userId });
    jest.spyOn(service as any, 'cancelById').mockResolvedValue(cancelled);
    const refund = { status: 'REFUNDED', amount: 125 };
    refunds.issueForBooking.mockResolvedValue(refund);
    const result = await service.cancelBooking(bookingId, userId);
    expect(refunds.issueForBooking).toHaveBeenCalledWith('flight', bookingId, 125);
    expect(result).toEqual({ ...cancelled.toObject(), refund });
  });

  it('does not issue a refund when cancellation policy gives zero refund', async () => {
    const cancelled = { _id: bookingId, status: FlightBookingStatus.CANCELLED, refundAmount: 0, toObject: () => ({ _id: bookingId, status: FlightBookingStatus.CANCELLED, refundAmount: 0 }) };
    bookings.findOne.mockResolvedValue({ _id: bookingId, userId });
    jest.spyOn(service as any, 'cancelById').mockResolvedValue(cancelled);
    const result = await service.cancelBooking(bookingId, userId);
    expect(refunds.issueForBooking).not.toHaveBeenCalled();
    expect(result).toEqual({ ...cancelled.toObject(), refund: null });
  });

  it('keeps the cancellation successful and reports a failed refund attempt', async () => {
    const cancelled = { _id: bookingId, status: FlightBookingStatus.CANCELLED, refundAmount: 125, toObject: () => ({ _id: bookingId, status: FlightBookingStatus.CANCELLED, refundAmount: 125 }) };
    bookings.findOne.mockResolvedValue({ _id: bookingId, userId });
    jest.spyOn(service as any, 'cancelById').mockResolvedValue(cancelled);
    refunds.issueForBooking.mockRejectedValue(new Error('Stripe unavailable'));
    const result = await service.cancelBooking(bookingId, userId);
    expect(result).toMatchObject({ status: FlightBookingStatus.CANCELLED, refund: { status: 'FAILED', amount: 125 } });
  });
});
