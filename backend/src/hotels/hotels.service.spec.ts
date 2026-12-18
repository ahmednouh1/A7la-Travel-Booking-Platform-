
import { HotelsService } from './hotels.service';
import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  HotelBookingStatus,
  HotelPaymentStatus,
} from './schemas/hotel-booking.schema';
import { RoomNightStatus } from './schemas/room-night.schema';

describe('HotelsService - automatic hold expiration', () => {
  let service: HotelsService;

  const bookingId = 'expired-booking-123';

  const booking = {
    _id: bookingId,
    bookingStatus: HotelBookingStatus.PENDING_PAYMENT,
    paymentStatus: HotelPaymentStatus.PENDING,
    holdExpiresAt: new Date(Date.now() - 60_000),
    save: jest.fn().mockResolvedValue(undefined),
  };

  const bookingQuery = {
    select: jest.fn().mockReturnThis(),
    session: jest.fn().mockReturnThis(),
    exec: jest.fn(),
  };

  const roomNightQuery = {
    updateMany: jest.fn(),
  };

  const session = {
    withTransaction: jest.fn(),
    endSession: jest.fn().mockResolvedValue(undefined),
  };

  const hotelBookingModel = {
    find: jest.fn(() => bookingQuery),
    findOne: jest.fn(() => bookingQuery),
  };

  const roomNightModel = {
    updateMany: jest.fn(),
  };

  const connection = {
    startSession: jest.fn().mockResolvedValue(session),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new HotelsService(
      {} as any,
      {} as any,
      roomNightModel as any,
      {} as any,
      hotelBookingModel as any,
      connection as any,
      {} as any, // moduleRef
    );

    booking.bookingStatus = HotelBookingStatus.PENDING_PAYMENT;
    booking.paymentStatus = HotelPaymentStatus.PENDING;

    bookingQuery.exec
      .mockResolvedValueOnce([{ _id: bookingId }])
      .mockResolvedValueOnce(booking);

    session.withTransaction.mockImplementation(
      async (callback: () => Promise<void>) => callback(),
    );
  });

  it('should release expired rooms and mark the booking as expired', async () => {
    await service.releaseExpiredHolds();

    expect(hotelBookingModel.find).toHaveBeenCalledWith({
      bookingStatus: HotelBookingStatus.PENDING_PAYMENT,
      holdExpiresAt: expect.objectContaining({
        $lte: expect.any(Date),
      }),
    });

    expect(roomNightModel.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        holdBookingId: bookingId,
        status: RoomNightStatus.HELD,
      }),
      expect.objectContaining({
        $set: { status: RoomNightStatus.AVAILABLE },
      }),
      { session },
    );

    expect(booking.bookingStatus).toBe(HotelBookingStatus.EXPIRED);
    expect(booking.paymentStatus).toBe(HotelPaymentStatus.FAILED);
    expect(booking.save).toHaveBeenCalledWith({ session });
    expect(session.endSession).toHaveBeenCalled();
  });

  it('should do nothing when there are no expired bookings', async () => {
    bookingQuery.exec.mockReset().mockResolvedValueOnce([]);

    await service.releaseExpiredHolds();

    expect(connection.startSession).not.toHaveBeenCalled();
    expect(roomNightModel.updateMany).not.toHaveBeenCalled();
  });
});

describe('HotelsService - hotel booking date validation', () => {
  it('rejects a booking with a past check-in date before opening a transaction', async () => {
    const connection = { startSession: jest.fn() };
    const service = new HotelsService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      connection as any,
      {} as any, // moduleRef
    );
    const yesterday = new Date();
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    const checkIn = yesterday.toISOString().slice(0, 10);
    const tomorrow = new Date();
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);

    await expect(
      service.createBooking(
        {
          hotelId: '507f1f77bcf86cd799439011',
          roomIds: ['507f1f77bcf86cd799439012'],
          checkIn,
          checkOut: tomorrow.toISOString().slice(0, 10),
          guests: 1,
        },
        '507f1f77bcf86cd799439013',
      ),
    ).rejects.toThrow(new BadRequestException('Check-in date cannot be in the past'));

    expect(connection.startSession).not.toHaveBeenCalled();
  });
});

describe('HotelsService - room deletion safety', () => {
  const hotelId = '507f1f77bcf86cd799439011';
  const roomId = '507f1f77bcf86cd799439012';
  const hotel = { _id: hotelId };
  const referenceQuery = {
    select: jest.fn().mockReturnThis(),
    exec: jest.fn(),
  };
  const roomQuery = { exec: jest.fn() };
  const hotelModel = { findById: jest.fn() };
  const hotelBookingModel = { findOne: jest.fn(() => referenceQuery) };
  const roomModel = { findOneAndDelete: jest.fn(() => roomQuery) };

  let service: HotelsService;

  beforeEach(() => {
    jest.clearAllMocks();
    hotelModel.findById.mockReturnValue({ exec: jest.fn().mockResolvedValue(hotel) });
    service = new HotelsService(
      hotelModel as any,
      roomModel as any,
      {} as any,
      {} as any,
      hotelBookingModel as any,
      {} as any,
      {} as any, // moduleRef
    );
  });

  it('rejects deleting a room referenced by a booking', async () => {
    referenceQuery.exec.mockResolvedValue({ _id: 'booking-1' });

    await expect(service.deleteRoom(hotelId, roomId)).rejects.toThrow(
      new ConflictException('Cannot delete a room referenced by a hotel booking'),
    );

    expect(hotelBookingModel.findOne).toHaveBeenCalledWith({ 'rooms.roomId': roomId });
    expect(roomModel.findOneAndDelete).not.toHaveBeenCalled();
  });

  it('deletes a room with no booking references', async () => {
    referenceQuery.exec.mockResolvedValue(null);
    const room = { _id: roomId };
    roomQuery.exec.mockResolvedValue(room);

    await expect(service.deleteRoom(hotelId, roomId)).resolves.toEqual({
      message: 'Room deleted successfully',
      deletedRoom: room,
    });

    expect(roomModel.findOneAndDelete).toHaveBeenCalledWith({
      _id: roomId,
      hotelId,
    });
  });
});

describe('hotelRefund (cancel a CONFIRMED booking)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { hotelRefund } = require('./hotel-refund');
  const now = new Date('2026-12-19T12:00:00Z');
  const inDays = (d: number) => new Date(now.getTime() + d * 24 * 60 * 60 * 1000);

  it.each([
    [10, 100, 2000],
    [7, 100, 2000],
    [6.9, 50, 1000],
    [3, 50, 1000],
    [2, 20, 400],
    [1, 20, 400],
    [0.5, 0, 0],
  ])('%s days before check-in -> %s%% (%s of 2000)', (days, percent, amount) => {
    expect(hotelRefund(2000, inDays(days as number), now)).toEqual(expect.objectContaining({ percent, amount }));
  });
});
