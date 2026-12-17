import { Types, createConnection, Connection } from 'mongoose';
import { FlightBookingsService } from './flight-bookings.service';
import { Flight, FlightSchema } from '../flights/schemas/flight.schema';
import {
  FlightBooking,
  FlightBookingSchema,
  FlightBookingStatus,
} from './schemas/flight-booking.schema';
import { FlightSeat, FlightSeatSchema } from './seats/flight-seat.schema';
import { FlightSeatsService } from './seats/flight-seats.service';

const runIntegration = process.env.RUN_FLIGHT_CONCURRENCY_INTEGRATION === 'true';
const integrationDescribe = runIntegration ? describe : describe.skip;

integrationDescribe('flight booking concurrency (MongoDB replica set)', () => {
  jest.setTimeout(30000);
  let connection: Connection;
  let service: FlightBookingsService;
  let flights: any;
  let bookings: any;
  let seatRecords: any;

  beforeAll(async () => {
    const uri =
      process.env.MONGODB_TEST_URI ??
      'mongodb://127.0.0.1:27017/a7la_flight_booking_test?replicaSet=rs0';
    connection = await createConnection(uri).asPromise();
    flights = connection.model(Flight.name, FlightSchema);
    bookings = connection.model(FlightBooking.name, FlightBookingSchema);
    seatRecords = connection.model(FlightSeat.name, FlightSeatSchema);
    await seatRecords.init();
    const airlines = {
      findById: jest.fn(() => ({
        select: () => ({
          session: () => ({ lean: async () => ({ isActive: true }) }),
        }),
      })),
    };
    service = new FlightBookingsService(
      bookings,
      flights,
      airlines as any,
      connection,
      {} as any,
    );
  });

  beforeEach(async () => {
    await connection.dropDatabase();
    await Promise.all([flights.syncIndexes(), bookings.syncIndexes(), seatRecords.syncIndexes()]);
  });

  afterAll(async () => {
    await connection?.close();
  });

  it('allows only one of two simultaneous bookings using the same passport on overlapping flights', async () => {
    const airlineId = new Types.ObjectId();
    const flightAId = new Types.ObjectId();
    const flightBId = new Types.ObjectId();
    const now = new Date();
    const departureA = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const arrivalA = new Date(departureA.getTime() + 4 * 60 * 60 * 1000);
    const departureB = new Date(departureA.getTime() + 60 * 60 * 1000);
    const arrivalB = new Date(departureB.getTime() + 60 * 60 * 1000);

    await flights.create([
      {
        _id: flightAId,
        airlineId,
        flightNumber: 'A7101',
        departureAirportCode: 'CAI',
        arrivalAirportCode: 'FRA',
        departureAt: departureA,
        arrivalAt: arrivalA,
        status: 'SCHEDULED',
        cabins: [{ cabinId: 'ECO-A', cabin: 'ECONOMY', price: 1000, totalSeats: 10, availableSeats: 9 }],
      },
      {
        _id: flightBId,
        airlineId,
        flightNumber: 'A7102',
        departureAirportCode: 'CAI',
        arrivalAirportCode: 'LXR',
        departureAt: departureB,
        arrivalAt: arrivalB,
        status: 'SCHEDULED',
        cabins: [{ cabinId: 'ECO-B', cabin: 'ECONOMY', price: 800, totalSeats: 10, availableSeats: 9 }],
      },
    ]);

    const userA = new Types.ObjectId();
    const userB = new Types.ObjectId();
    const expiresAt = new Date(Date.now() + 10 * 60_000);
    const [holdA, holdB] = await bookings.create([
      {
        userId: userA,
        flightId: flightAId,
        cabinId: 'ECO-A',
        cabin: 'ECONOMY',
        passengerCount: 1,
        unitPrice: 1000,
        agreedPrice: 1000,
        bookingReference: 'A7F-CONCUR001',
        status: FlightBookingStatus.HELD,
        holdExpiresAt: expiresAt,
        passengers: [],
      },
      {
        userId: userB,
        flightId: flightBId,
        cabinId: 'ECO-B',
        cabin: 'ECONOMY',
        passengerCount: 1,
        unitPrice: 800,
        agreedPrice: 800,
        bookingReference: 'A7F-CONCUR002',
        status: FlightBookingStatus.HELD,
        holdExpiresAt: expiresAt,
        passengers: [],
      },
    ]);

    const passenger = {
      firstName: 'Alex',
      lastName: 'Smith',
      passengerType: 'ADULT',
      dateOfBirth: '1990-01-01',
      passportNumber: 'A1234567',
    };
    const results = await Promise.allSettled([
      service.createBooking({ holdId: String(holdA._id), passengers: [passenger] }, { userId: String(userA) } as any),
      service.createBooking({ holdId: String(holdB._id), passengers: [passenger] }, { userId: String(userB) } as any),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const persisted = await bookings.find({ _id: { $in: [holdA._id, holdB._id] } }).lean();
    expect(persisted.filter((booking: any) => booking.status === FlightBookingStatus.PENDING_PAYMENT)).toHaveLength(1);
    expect(persisted.filter((booking: any) => booking.status === FlightBookingStatus.HELD)).toHaveLength(1);
  });

  it('allows only one simultaneous hold when two users compete for the final seat', async () => {
    const airlineId = new Types.ObjectId();
    const flightId = new Types.ObjectId();
    const departureAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await flights.create({
      _id: flightId,
      airlineId,
      flightNumber: 'A7103',
      departureAirportCode: 'CAI',
      arrivalAirportCode: 'LHR',
      departureAt,
      arrivalAt: new Date(departureAt.getTime() + 4 * 60 * 60 * 1000),
      status: 'SCHEDULED',
      cabins: [{ cabinId: 'LAST-SEAT', cabin: 'ECONOMY', price: 1200, totalSeats: 1, availableSeats: 1 }],
    });

    const results = await Promise.allSettled([
      service.createHold(
        { flightId: String(flightId), cabinId: 'LAST-SEAT', passengerCount: 1 },
        { userId: String(new Types.ObjectId()) } as any,
      ),
      service.createHold(
        { flightId: String(flightId), cabinId: 'LAST-SEAT', passengerCount: 1 },
        { userId: String(new Types.ObjectId()) } as any,
      ),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const savedFlight = await flights.findById(flightId).lean();
    expect(savedFlight.cabins[0].availableSeats).toBe(0);
    expect(await bookings.countDocuments({ flightId, status: FlightBookingStatus.HELD })).toBe(1);
  });


  it('releases an expired hold immediately when another traveler requests those seats', async () => {
    const airlineId = new Types.ObjectId();
    const flightId = new Types.ObjectId();
    const departureAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await flights.create({
      _id: flightId,
      airlineId,
      flightNumber: 'A7104',
      departureAirportCode: 'CAI',
      arrivalAirportCode: 'AMM',
      departureAt,
      arrivalAt: new Date(departureAt.getTime() + 2 * 60 * 60 * 1000),
      status: 'SCHEDULED',
      cabins: [{ cabinId: 'EXPIRING-SEAT', cabin: 'ECONOMY', price: 700, totalSeats: 1, availableSeats: 1 }],
    });

    const first = await service.createHold(
      { flightId: String(flightId), cabinId: 'EXPIRING-SEAT', passengerCount: 1 },
      { userId: String(new Types.ObjectId()) } as any,
    );
    const expiryUpdate = await bookings.updateOne(
      { _id: first.hold._id },
      { $set: { holdExpiresAt: new Date(Date.now() - 1000) } },
    );
    expect(expiryUpdate.modifiedCount).toBe(1);
    const expiredBeforeRetry = await bookings.find({
      flightId,
      cabinId: 'EXPIRING-SEAT',
      status: FlightBookingStatus.HELD,
      holdExpiresAt: { $lte: new Date() },
    }).lean();
    expect(expiredBeforeRetry).toHaveLength(1);
    const expiredUsingServiceFilter = await bookings.find({
      flightId: String(flightId),
      cabinId: 'EXPIRING-SEAT',
      status: { $in: [FlightBookingStatus.HELD, FlightBookingStatus.PENDING_PAYMENT] },
      holdExpiresAt: { $lte: new Date() },
    }).lean();
    expect(expiredUsingServiceFilter).toHaveLength(1);

    let second: any;
    try {
      second = await service.createHold(
        { flightId: String(flightId), cabinId: 'EXPIRING-SEAT', passengerCount: 1 },
        { userId: String(new Types.ObjectId()) } as any,
      );
    } catch (error) {
      const holdAfterFailure = await bookings.findById(first.hold._id).lean();
      const flightAfterFailure = await flights.findById(flightId).lean();
      throw new Error(
        `Expired-hold retry failed: status=${holdAfterFailure?.status}, availableSeats=${flightAfterFailure?.cabins?.[0]?.availableSeats}, cause=${String(error)}`,
      );
    }

    const expired = await bookings.findById(first.hold._id).lean();
    const savedFlight = await flights.findById(flightId).lean();
    expect(expired.status).toBe(FlightBookingStatus.EXPIRED);
    expect(second.hold._id).toBeDefined();
    expect(savedFlight.cabins[0].availableSeats).toBe(0);
    expect(await bookings.countDocuments({ flightId, status: FlightBookingStatus.HELD })).toBe(1);
  });


  it('allows only one traveler to claim the same seat at the same time', async () => {
    const airlineId = new Types.ObjectId();
    const flightId = new Types.ObjectId();
    const departureAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await flights.create({
      _id: flightId,
      airlineId,
      flightNumber: 'A7105',
      departureAirportCode: 'CAI',
      arrivalAirportCode: 'DXB',
      departureAt,
      arrivalAt: new Date(departureAt.getTime() + 3 * 60 * 60 * 1000),
      status: 'SCHEDULED',
      cabins: [{ cabinId: 'ECO', cabin: 'ECONOMY', price: 1000, totalSeats: 1, availableSeats: 1 }],
    });
    const userA = new Types.ObjectId();
    const userB = new Types.ObjectId();
    const [bookingA, bookingB] = await bookings.create([
      {
        userId: userA,
        flightId,
        cabinId: 'ECO',
        cabin: 'ECONOMY',
        passengerCount: 1,
        unitPrice: 1000,
        agreedPrice: 1000,
        bookingReference: 'A7F-SEAT001',
        status: FlightBookingStatus.CONFIRMED,
        passengers: [{ firstName: 'Alex', lastName: 'One', passengerType: 'ADULT', dateOfBirth: new Date('1990-01-01'), passportNumber: 'A1234567' }],
      },
      {
        userId: userB,
        flightId,
        cabinId: 'ECO',
        cabin: 'ECONOMY',
        passengerCount: 1,
        unitPrice: 1000,
        agreedPrice: 1000,
        bookingReference: 'A7F-SEAT002',
        status: FlightBookingStatus.CONFIRMED,
        passengers: [{ firstName: 'Alex', lastName: 'Two', passengerType: 'ADULT', dateOfBirth: new Date('1990-01-01'), passportNumber: 'B1234567' }],
      },
    ]);
    const service = new FlightSeatsService(seatRecords, bookings, flights, connection);

    const results = await Promise.allSettled([
      service.chooseSeat(String(bookingA._id), String(userA), { passengerIndex: 0, seat: '1A' }),
      service.chooseSeat(String(bookingB._id), String(userB), { passengerIndex: 0, seat: '1A' }),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(await seatRecords.countDocuments({ flightId, seat: '1A' })).toBe(1);
    const saved = await bookings.find({ _id: { $in: [bookingA._id, bookingB._id] } }).lean();
    expect(saved.filter((booking: any) => booking.passengers[0].seat === '1A')).toHaveLength(1);
  });

});
