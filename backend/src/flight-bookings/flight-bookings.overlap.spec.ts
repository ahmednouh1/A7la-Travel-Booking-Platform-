import { ConflictException } from '@nestjs/common';
import { Types } from 'mongoose';
import { FlightBookingsService } from './flight-bookings.service';
import { FlightBookingStatus } from './schemas/flight-booking.schema';

/** A traveler cannot hold/book two flights whose times overlap. */
describe('FlightBookingsService overlapping flights', () => {
  const userId = '64f000000000000000000001';
  const now = new Date('2026-12-19T08:00:00Z');
  const target = { _id: new Types.ObjectId(), departureAt: new Date('2026-12-24T10:00:00Z'), arrivalAt: new Date('2026-12-24T11:30:00Z') };
  const chain = (value: unknown) => ({ select: () => ({ session: () => ({ lean: jest.fn().mockResolvedValue(value) }) }) });

  function setup(active: unknown[], clash: unknown) {
    const bookings = { find: jest.fn().mockReturnValue(chain(active)) };
    const flights = { findOne: jest.fn().mockReturnValue(chain(clash)) };
    const service = new FlightBookingsService(bookings as any, flights as any, {} as any, {} as any, {} as any);
    const check = (service as any).assertNoOverlappingBooking.bind(service);
    return { check, bookings, flights };
  }

  it('allows the hold when the traveler has no active bookings', async () => {
    const { check, flights } = setup([], null);
    await expect(check(userId, target, now, {})).resolves.toBeUndefined();
    expect(flights.findOne).not.toHaveBeenCalled();
  });

  it('refuses a flight that overlaps an active booking (409)', async () => {
    const other = new Types.ObjectId();
    const { check, bookings, flights } = setup(
      [{ flightId: other, bookingReference: 'A7F-ABC' }],
      { _id: other, flightNumber: 'NW101', departureAirportCode: 'CAI', arrivalAirportCode: 'LXR', departureAt: new Date('2026-12-24T10:30:00Z'), arrivalAt: new Date('2026-12-24T11:35:00Z') },
    );
    await expect(check(userId, target, now, {})).rejects.toThrow(ConflictException);
    await expect(check(userId, target, now, {})).rejects.toThrow(/overlaps with your booking A7F-ABC on flight NW101/);
    // overlap = other departs before this one lands AND lands after this one departs
    const filter = flights.findOne.mock.calls[0][0];
    // ... with a 1-hour minimum connection on both sides
    expect(filter.departureAt).toEqual({ $lt: new Date(target.arrivalAt.getTime() + 3_600_000) });
    expect(filter.arrivalAt).toEqual({ $gt: new Date(target.departureAt.getTime() - 3_600_000) });
    // only CONFIRMED, or holds that have not expired, count
    const activeFilter = bookings.find.mock.calls[0][0];
    expect(activeFilter.$or[0]).toEqual({ status: FlightBookingStatus.CONFIRMED });
    expect(activeFilter.$or[1].status.$in).toEqual([FlightBookingStatus.HELD, FlightBookingStatus.PENDING_PAYMENT]);
  });

  it('refuses the same flight twice with a clear message', async () => {
    const { check } = setup(
      [{ flightId: target._id, bookingReference: 'A7F-SAME' }],
      { _id: target._id, flightNumber: 'NW101', departureAirportCode: 'CAI', arrivalAirportCode: 'LXR', departureAt: target.departureAt },
    );
    await expect(check(userId, target, now, {})).rejects.toThrow(/already have a booking on this flight \(A7F-SAME\)/);
  });

  it('refuses a flight that leaves less than 1 hour after another one lands', async () => {
    const other = new Types.ObjectId();
    // other lands 11:00, this one departs 11:30 (same day, 30 minutes later)
    const later = { ...target, departureAt: new Date('2026-12-24T11:30:00Z'), arrivalAt: new Date('2026-12-24T13:00:00Z') };
    const { check } = setup(
      [{ flightId: other, bookingReference: 'A7F-GAP' }],
      { _id: other, flightNumber: 'NW200', departureAirportCode: 'CAI', arrivalAirportCode: 'FRA', departureAt: new Date('2026-12-24T07:00:00Z'), arrivalAt: new Date('2026-12-24T11:00:00Z') },
    );
    await expect(check(userId, later, now, {})).rejects.toThrow(/less than 60 minutes from your booking A7F-GAP/);
  });

  it('allows the hold when active bookings do not overlap in time', async () => {
    const { check } = setup([{ flightId: new Types.ObjectId(), bookingReference: 'A7F-LATER' }], null);
    await expect(check(userId, target, now, {})).resolves.toBeUndefined();
  });
});
