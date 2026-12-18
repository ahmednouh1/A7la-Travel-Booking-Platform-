import { Types } from 'mongoose';
import { FlightBookingsService } from './flight-bookings.service';

describe('flight passport reservation concurrency guard', () => {
  it('writes to all nearby flight records in the same transaction before checking existing passengers', async () => {
    const now = new Date('2026-12-19T08:00:00Z');
    const holdId = new Types.ObjectId();
    const target = {
      _id: new Types.ObjectId(),
      departureAt: new Date('2026-12-24T08:00:00Z'),
      arrivalAt: new Date('2026-12-24T12:00:00Z'),
    };
    const nearbyFlight = {
      _id: new Types.ObjectId(),
      flightNumber: 'NW200',
      departureAirportCode: 'CAI',
      arrivalAirportCode: 'LXR',
      departureAt: new Date('2026-12-24T09:00:00Z'),
      arrivalAt: new Date('2026-12-24T10:05:00Z'),
    };
    const session = {} as any;
    const nearbyQuery: any = {
      select: jest.fn().mockReturnThis(),
      session: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([nearbyFlight]),
    };
    const clashQuery: any = {
      select: jest.fn().mockReturnThis(),
      session: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue(null),
    };
    const flights = {
      find: jest.fn().mockReturnValue(nearbyQuery),
      updateMany: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    };
    const bookings = { findOne: jest.fn().mockReturnValue(clashQuery) };
    const service = new FlightBookingsService(
      bookings as any,
      flights as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await expect(
      service.assertPassengersFree(['A1234567'], target, holdId, now, session),
    ).resolves.toBeUndefined();

    expect(nearbyQuery.session).toHaveBeenCalledWith(session);
    expect(flights.updateMany).toHaveBeenCalledWith(
      { _id: { $in: [nearbyFlight._id] } },
      { $inc: { passportReservationVersion: 1 } },
      { session },
    );
    expect(clashQuery.session).toHaveBeenCalledWith(session);
    expect(flights.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
      bookings.findOne.mock.invocationCallOrder[0],
    );
  });
});
