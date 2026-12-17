import { ConflictException } from '@nestjs/common';
import { Types } from 'mongoose';
import { FlightBookingsService } from './flight-bookings.service';
import { FlightBookingStatus } from './schemas/flight-booking.schema';

/** One person (passport) cannot be on two flights whose times overlap or are < 1 hour apart. */
describe('FlightBookingsService passenger already flying', () => {
  const now = new Date('2026-12-19T08:00:00Z');
  const holdId = new Types.ObjectId();
  // Cairo -> Frankfurt 08:00-12:00 UTC
  const target = { _id: new Types.ObjectId(), departureAt: new Date('2026-12-24T08:00:00Z'), arrivalAt: new Date('2026-12-24T12:00:00Z') };
  const lean = (value: unknown) => {
    const chain: any = { lean: jest.fn().mockResolvedValue(value) };
    chain.session = () => chain; // the check also runs inside a transaction
    return { select: () => chain };
  };
  const person = { firstName: 'Kero', lastName: 'Bassem', passportNumber: 'A1234567' };

  function setup(nearby: unknown[], clash: unknown) {
    const flights = { find: jest.fn().mockReturnValue(lean(nearby)) };
    const bookings = { findOne: jest.fn().mockReturnValue(lean(clash)) };
    const service = new FlightBookingsService(bookings as any, flights as any, {} as any, {} as any, {} as any);
    const check = (service as any).assertPassengersFree.bind(service);
    return { check, flights, bookings };
  }
  const flight = (from: string, to: string, dep: string, arr: string, id = new Types.ObjectId()) => ({
    _id: id, flightNumber: 'NW200', departureAirportCode: from, arrivalAirportCode: to,
    departureAt: new Date(dep), arrivalAt: new Date(arr),
  });

  it('allows the passenger when no flight is near this time', async () => {
    const { check, bookings } = setup([], null);
    await expect(check(['A1234567'], target, holdId, now)).resolves.toBeUndefined();
    expect(bookings.findOne).not.toHaveBeenCalled();
  });

  it('refuses a passport already on a flight in the air at the same time (09:00 departure while flying 08:00-12:00)', async () => {
    const other = flight('CAI', 'LXR', '2026-12-24T09:00:00Z', '2026-12-24T10:05:00Z');
    const { check, flights, bookings } = setup([other], { flightId: other._id, passengers: [person] });
    await expect(check(['A1234567'], target, holdId, now)).rejects.toThrow(ConflictException);
    await expect(check(['A1234567'], target, holdId, now)).rejects.toThrow(/Kero Bassem \(passport A1234567\).*same time/);
    // nearby = departs before this lands + 1h, lands after this departs - 1h
    const f = flights.find.mock.calls[0][0];
    expect(f.departureAt).toEqual({ $lt: new Date('2026-12-24T13:00:00Z') });
    expect(f.arrivalAt).toEqual({ $gt: new Date('2026-12-24T07:00:00Z') });
    // only this passport, other bookings, CONFIRMED or unexpired PENDING_PAYMENT, by any account
    const b = bookings.findOne.mock.calls[0][0];
    expect(b['passengers.passportNumber']).toEqual({ $in: ['A1234567'] });
    expect(b._id).toEqual({ $ne: holdId });
    expect(b.userId).toBeUndefined();
    expect(b.$or).toEqual([
      { status: FlightBookingStatus.CONFIRMED },
      { status: FlightBookingStatus.PENDING_PAYMENT, holdExpiresAt: { $gt: now } },
    ]);
  });

  it('refuses a flight leaving less than 1 hour after the passenger lands', async () => {
    const other = flight('ALX', 'CAI', '2026-12-24T06:00:00Z', '2026-12-24T07:30:00Z');
    const { check } = setup([other], { flightId: other._id, passengers: [person] });
    await expect(check(['A1234567'], target, holdId, now)).rejects.toThrow(/less than 60 minutes/);
  });

  it('refuses the same person on the same flight twice', async () => {
    const same = flight('CAI', 'FRA', '2026-12-24T08:00:00Z', '2026-12-24T12:00:00Z', target._id);
    const { check } = setup([same], { flightId: same._id, passengers: [person] });
    await expect(check(['A1234567'], target, holdId, now)).rejects.toThrow(/already booked on this flight/);
  });

  it('allows other people (e.g. a family member) on a flight at the same time', async () => {
    const other = flight('CAI', 'LXR', '2026-12-24T09:00:00Z', '2026-12-24T10:05:00Z');
    const { check } = setup([other], null); // nobody with this passport there
    await expect(check(['B7654321'], target, holdId, now)).resolves.toBeUndefined();
  });
});
