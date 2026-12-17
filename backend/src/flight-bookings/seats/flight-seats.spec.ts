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

describe('FlightSeatsService (FLT-28)', () => {
  const userId = new Types.ObjectId().toString();
  const flightId = new Types.ObjectId();
  const bookingId = new Types.ObjectId();
  const otherBookingId = new Types.ObjectId();

  type Holder = {
    bookingId: Types.ObjectId;
    passengerIndex: number;
    seat: string;
  };
  type Opts = {
    status?: FlightBookingStatus;
    flightStatus?: string;
    departureAt?: Date;
    /** who already has a seat record for the requested seat */
    holder?: Holder;
    /** the holder booking as isHeld() sees it (null = not CONFIRMED anymore) */
    holderBooking?: { passengers: { seat?: string }[] } | null;
    /** existing seat records on the flight (for the seat map) */
    flightSeats?: Holder[];
    confirmedIds?: Types.ObjectId[];
    staleBookingIds?: Types.ObjectId[];
  };

  function setup(opts: Opts = {}) {
    const booking = {
      _id: bookingId,
      userId,
      flightId,
      cabinId: 'ECO',
      cabin: 'ECONOMY',
      status: opts.status ?? FlightBookingStatus.CONFIRMED,
      bookingReference: 'ABC123',
      passengers: [
        { firstName: 'A', lastName: 'B', passengerType: 'ADULT' },
        { firstName: 'C', lastName: 'D', passengerType: 'ADULT', seat: '3A' },
      ],
    };
    const flight = {
      _id: flightId,
      flightNumber: 'MS1',
      status: opts.flightStatus ?? 'SCHEDULED',
      departureAt: opts.departureAt ?? new Date(Date.now() + 86_400_000),
      cabins,
    };
    const query = (value: unknown) => ({
      session: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue(value),
    });
    const seats = {
      create: jest.fn().mockResolvedValue([]),
      find: jest.fn(() => query(opts.flightSeats ?? [])),
      findOne: jest.fn(() =>
        query(
          opts.holder ? { _id: new Types.ObjectId(), flightId, ...opts.holder } : null,
        ),
      ),
      deleteOne: jest.fn().mockResolvedValue({ deletedCount: 1 }),
      deleteMany: jest.fn().mockResolvedValue({ deletedCount: 0 }),
    };
    const bookings = {
      findOne: jest.fn((filter: Record<string, unknown>) =>
        filter.userId ? query(booking) : query(opts.holderBooking ?? null),
      ),
      find: jest.fn(() =>
        query(
          (opts.confirmedIds ?? []).map((_id) => ({
            _id,
            passengers: opts.staleBookingIds?.some((staleId) => String(staleId) === String(_id))
              ? []
              : (opts.flightSeats ?? [])
                  .filter((seat) => String(seat.bookingId) === String(_id))
                  .map((seat) => ({ seat: seat.seat })),
          })),
        ),
      ),
      updateOne: jest.fn().mockResolvedValue({ matchedCount: 1 }),
    };
    const flights = { findOne: jest.fn(() => query(flight)) };
    const session = {
      withTransaction: jest.fn(async (callback: () => Promise<void>) => callback()),
      endSession: jest.fn().mockResolvedValue(undefined),
    };
    const connection = { startSession: jest.fn().mockResolvedValue(session) };
    const service = new FlightSeatsService(
      seats as any,
      bookings as any,
      flights as any,
      connection as any,
    );
    return { service, seats, bookings, session };
  }
  const choose = (o: Opts, passengerIndex: number, seat: string) =>
    setup(o).service.chooseSeat(bookingId.toString(), userId, {
      passengerIndex,
      seat,
    });

  it('saves a free seat on the passenger and releases the old one', async () => {
    const { service, seats, bookings } = setup();
    await service.chooseSeat(bookingId.toString(), userId, {
      passengerIndex: 0,
      seat: '3C',
    });
    expect(seats.create).toHaveBeenCalledWith(
      [expect.objectContaining({ seat: '3C', passengerIndex: 0 })],
      { session: expect.any(Object) },
    );
    expect(seats.deleteMany).toHaveBeenCalledWith(
      {
        bookingId,
        passengerIndex: 0,
        seat: { $ne: '3C' },
      },
      { session: expect.any(Object) },
    );
    expect(bookings.updateOne).toHaveBeenCalledWith(
      {
        _id: bookingId,
        userId: { $in: [userId, new Types.ObjectId(userId)] },
        flightId: { $in: [flightId, String(flightId)] },
        status: FlightBookingStatus.CONFIRMED,
      },
      { $set: { 'passengers.0.seat': '3C' } },
      { session: expect.any(Object) },
    );
  });

  it('refuses a seat outside my cabin', async () => {
    await expect(choose({}, 0, '1A')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('refuses a seat another traveler holds on a confirmed booking', async () => {
    const holder = { bookingId: otherBookingId, passengerIndex: 0, seat: '3C' };
    const { service, seats } = setup({
      holder,
      holderBooking: { passengers: [{ seat: '3C' }] },
    });
    seats.create.mockRejectedValue({ code: 11000 });
    await expect(
      service.chooseSeat(bookingId.toString(), userId, {
        passengerIndex: 0,
        seat: '3C',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuses a seat my other passenger already has', async () => {
    const holder = { bookingId, passengerIndex: 1, seat: '3A' };
    const { service, seats } = setup({
      holder,
      holderBooking: { passengers: [{}, { seat: '3A' }] },
    });
    seats.create.mockRejectedValue({ code: 11000 });
    await expect(
      service.chooseSeat(bookingId.toString(), userId, {
        passengerIndex: 0,
        seat: '3A',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('takes over a seat left by a cancelled booking', async () => {
    const holder = { bookingId: otherBookingId, passengerIndex: 0, seat: '3C' };
    const { service, seats } = setup({ holder, holderBooking: null });
    seats.create.mockResolvedValueOnce([]);
    await service.chooseSeat(bookingId.toString(), userId, {
      passengerIndex: 0,
      seat: '3C',
    });
    expect(seats.deleteOne).toHaveBeenCalled();
    expect(seats.create).toHaveBeenCalledTimes(1);
  });

  it('takes over a stale seat record even if its booking is still confirmed', async () => {
    const holder = { bookingId: otherBookingId, passengerIndex: 0, seat: '3C' };
    const { service, seats } = setup({
      holder,
      holderBooking: { passengers: [{}] },
      confirmedIds: [otherBookingId],
    });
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

  it('refuses unpaid or cancelled bookings', async () => {
    for (const status of [
      FlightBookingStatus.HELD,
      FlightBookingStatus.PENDING_PAYMENT,
      FlightBookingStatus.CANCELLED,
      FlightBookingStatus.EXPIRED,
    ]) {
      await expect(choose({ status }, 0, '3C')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    }
  });

  it('refuses departed and cancelled flights', async () => {
    await expect(
      choose({ departureAt: new Date(Date.now() - 1000) }, 0, '3C'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      choose({ flightStatus: 'CANCELLED' }, 0, '3C'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses a passenger that is not on the booking', async () => {
    await expect(choose({}, 2, '3C')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('seat map: other confirmed seats are taken, cancelled ones and stale own records are free', async () => {
    const live = new Types.ObjectId();
    const dead = new Types.ObjectId();
    const { service } = setup({
      flightSeats: [
        { bookingId: live, passengerIndex: 0, seat: '3B' },
        { bookingId: dead, passengerIndex: 0, seat: '3D' },
        { bookingId: bookingId, passengerIndex: 1, seat: '3A' }, // listed on my booking
        { bookingId: bookingId, passengerIndex: 0, seat: '4A' }, // stale: my booking does not list it
        { bookingId: otherBookingId, passengerIndex: 0, seat: '3E' }, // stale: other confirmed booking no longer lists it
      ],
      confirmedIds: [live, bookingId, otherBookingId],
      staleBookingIds: [otherBookingId],
    });
    const map = await service.getSeatMap(bookingId.toString(), userId);
    const status = Object.fromEntries(
      map.rows.flatMap((r) => r.seats).map((s) => [s.seat, s.status]),
    );
    expect(status).toMatchObject({
      '3A': 'MINE',
      '3B': 'TAKEN',
      '3D': 'FREE',
      '4A': 'FREE',
      '3E': 'FREE',
      '3C': 'FREE',
    });
    expect(map.canChoose).toBe(true);
  });
});
