import { BadRequestException, ConflictException } from '@nestjs/common';
import { Types } from 'mongoose';
import { FlightBookingStatus } from '../schemas/flight-booking.schema';
import { FlightSeatsService } from './flight-seats.service';
import { buildSeatLayout, seatsOfCabin } from './seat-map';

const cabins = [
  { cabinId: 'ECO', cabin: 'ECONOMY', totalSeats: 8 },
  { cabinId: 'BUS', cabin: 'BUSINESS', totalSeats: 5 },
];

describe('seat layout (FLT-28)', () => {
  it('puts business in front and numbers rows across the aircraft', () => {
    const layout = buildSeatLayout(cabins);
    expect(layout.get('BUS')).toEqual([
      { row: 1, seats: ['1A', '1C', '1D', '1F'] },
      { row: 2, seats: ['2A'] },
    ]);
    expect(layout.get('ECO')).toEqual([
      { row: 3, seats: ['3A', '3B', '3C', '3D', '3E', '3F'] },
      { row: 4, seats: ['4A', '4B'] },
    ]);
    expect(seatsOfCabin(cabins, 'ECO').size).toBe(8);
  });
});

describe('FlightSeatsService.chooseSeat (FLT-28)', () => {
  const userId = new Types.ObjectId().toString();
  const flightId = new Types.ObjectId();
  const bookingId = new Types.ObjectId();

  function setup(
    opts: {
      status?: FlightBookingStatus;
      departureAt?: Date;
      holderConfirmed?: boolean;
    } = {},
  ) {
    const booking = {
      _id: bookingId,
      userId,
      flightId,
      cabinId: 'ECO',
      cabin: 'ECONOMY',
      status: opts.status ?? FlightBookingStatus.CONFIRMED,
      bookingReference: 'ABC123',
      passengers: [{ firstName: 'A', lastName: 'B', passengerType: 'ADULT' }],
    };
    const flight = {
      _id: flightId,
      flightNumber: 'MS1',
      status: 'SCHEDULED',
      departureAt: opts.departureAt ?? new Date(Date.now() + 86_400_000),
      cabins,
    };
    const lean = (value: unknown) => ({ lean: () => Promise.resolve(value) });
    const otherBooking = new Types.ObjectId();
    const seats = {
      create: jest.fn(),
      find: jest.fn(() => lean([])),
      findOne: jest.fn(() =>
        lean({ _id: new Types.ObjectId(), bookingId: otherBooking }),
      ),
      deleteOne: jest.fn(),
      deleteMany: jest.fn(),
    };
    const bookings = {
      findOne: jest.fn(() => lean(booking)),
      find: jest.fn(() => ({
        select: () => lean(opts.holderConfirmed ? [{ _id: otherBooking }] : []),
      })),
      updateOne: jest.fn(),
    };
    const flights = { findOne: jest.fn(() => lean(flight)) };
    const service = new FlightSeatsService(
      seats as any,
      bookings as any,
      flights as any,
    );
    return { service, seats, bookings };
  }

  it('saves a free seat on the passenger', async () => {
    const { service, seats, bookings } = setup();
    await service.chooseSeat(bookingId.toString(), userId, {
      passengerIndex: 0,
      seat: '3C',
    });
    expect(seats.create).toHaveBeenCalledWith(
      expect.objectContaining({ seat: '3C', passengerIndex: 0 }),
    );
    expect(bookings.updateOne).toHaveBeenCalledWith(
      { _id: bookingId },
      { $set: { 'passengers.0.seat': '3C' } },
    );
  });

  it('refuses a seat outside my cabin', async () => {
    const { service } = setup();
    await expect(
      service.chooseSeat(bookingId.toString(), userId, {
        passengerIndex: 0,
        seat: '1A',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses a seat held by another confirmed booking', async () => {
    const { service, seats } = setup({ holderConfirmed: true });
    seats.create.mockRejectedValue({ code: 11000 });
    await expect(
      service.chooseSeat(bookingId.toString(), userId, {
        passengerIndex: 0,
        seat: '3C',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('takes over a seat left by a cancelled booking', async () => {
    const { service, seats } = setup({ holderConfirmed: false });
    seats.create
      .mockRejectedValueOnce({ code: 11000 })
      .mockResolvedValueOnce(undefined);
    await service.chooseSeat(bookingId.toString(), userId, {
      passengerIndex: 0,
      seat: '3C',
    });
    expect(seats.deleteOne).toHaveBeenCalled();
    expect(seats.create).toHaveBeenCalledTimes(2);
  });

  it('refuses unpaid bookings, departed flights and unknown passengers', async () => {
    await expect(
      setup({ status: FlightBookingStatus.PENDING_PAYMENT }).service.chooseSeat(
        bookingId.toString(),
        userId,
        {
          passengerIndex: 0,
          seat: '3C',
        },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      setup({ departureAt: new Date(Date.now() - 1000) }).service.chooseSeat(
        bookingId.toString(),
        userId,
        {
          passengerIndex: 0,
          seat: '3C',
        },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      setup().service.chooseSeat(bookingId.toString(), userId, {
        passengerIndex: 3,
        seat: '3C',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
