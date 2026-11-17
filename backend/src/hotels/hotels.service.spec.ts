
import { HotelsService } from './hotels.service';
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
