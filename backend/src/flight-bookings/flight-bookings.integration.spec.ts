/**
 * Integration tests for the flight booking module (FLT-19 .. FLT-26).
 *
 * They run the REAL controller + service against a REAL MongoDB replica set (transactions are
 * needed), so concurrency problems (overselling, double booking, double cancel) show up for real.
 *
 *   TEST_MONGO_URI="mongodb://127.0.0.1:27017/a7la_test?replicaSet=rs0" npm test -- flight-bookings.integration
 *
 * Without TEST_MONGO_URI the whole file is skipped, so a normal `npm test` is not affected.
 * NEVER point TEST_MONGO_URI at the shared Atlas database: every test wipes the collections.
 */
import { CanActivate, ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { MongooseModule, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Model, Types } from 'mongoose';
import request from 'supertest';
import { AllExceptionsFilter } from '../common/all-exceptions.filter';
import { Role } from '../common/role.enum';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Airline, AirlineSchema } from '../flights/schemas/airline.schema';
import { Flight, FlightSchema } from '../flights/schemas/flight.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { BookingType } from '../payments/booking-type.enum';
import { RefundsService } from '../payments/refunds.service';
import { FlightChangeService } from './change/flight-change.service';
import { FlightBookingsController } from './flight-bookings.controller';
import { FlightBookingsService } from './flight-bookings.service';
import { FlightBooking, FlightBookingSchema, FlightBookingStatus } from './schemas/flight-booking.schema';
import { FlightSeat, FlightSeatSchema } from './seats/flight-seat.schema';
import { FlightSeatsService } from './seats/flight-seats.service';

const URI = process.env.TEST_MONGO_URI;
const d = URI ? describe : describe.skip;

const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY);
const oid = () => new Types.ObjectId().toString();
let airlineSeq = 0;

/** Test guard: the "logged in" user comes from the x-test-user header. No header = 401. */
class FakeJwtGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const raw = req.headers['x-test-user'];
    if (!raw) return false;
    req.user = JSON.parse(String(raw));
    return true;
  }
}

d('Flight bookings (integration, real MongoDB)', () => {
  let app: INestApplication;
  let service: FlightBookingsService;
  let flights: Model<any>;
  let bookings: Model<any>;
  let airlines: Model<any>;
  const refunds = { issueForBooking: jest.fn() };
  const notifications = { create: jest.fn() };

  beforeAll(async () => {
    process.env.FLIGHT_HOLD_DURATION_MINUTES = '10';
    const moduleRef = await Test.createTestingModule({
      imports: [
        MongooseModule.forRoot(URI as string),
        MongooseModule.forFeature([
          { name: FlightBooking.name, schema: FlightBookingSchema },
          { name: Flight.name, schema: FlightSchema },
          { name: Airline.name, schema: AirlineSchema },
          { name: FlightSeat.name, schema: FlightSeatSchema },
        ]),
      ],
      controllers: [FlightBookingsController],
      providers: [
        FlightBookingsService,
        FlightSeatsService,
        { provide: FlightChangeService, useValue: {} },
        { provide: RefundsService, useValue: refunds },
        { provide: NotificationsService, useValue: notifications },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useClass(FakeJwtGuard)
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new AllExceptionsFilter());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();

    service = moduleRef.get(FlightBookingsService);
    flights = moduleRef.get(getModelToken(Flight.name));
    bookings = moduleRef.get(getModelToken(FlightBooking.name));
    airlines = moduleRef.get(getModelToken(Airline.name));
    await Promise.all([flights.init(), bookings.init(), airlines.init()]);
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await Promise.all([flights.deleteMany({}), bookings.deleteMany({}), airlines.deleteMany({})]);
    refunds.issueForBooking.mockReset().mockImplementation(async (_t, _id, amount) => ({ status: 'PENDING', amount }));
    notifications.create.mockReset().mockResolvedValue(undefined);
  });

  // ---------- helpers ----------
  const as = (userId: string, role: Role = Role.USER) => JSON.stringify({ userId, email: `${userId}@x.test`, role });
  const post = (url: string, userId: string, body?: object, role?: Role) =>
    request(app.getHttpServer()).post(url).set('x-test-user', as(userId, role)).send(body ?? {});
  const get = (url: string, userId: string, role?: Role) =>
    request(app.getHttpServer()).get(url).set('x-test-user', as(userId, role));

  async function mkAirline(extra: Record<string, unknown> = {}) {
    return airlines.create({
      name: 'Test Air',
      code: `T${String(++airlineSeq).padStart(2, '0')}`,
      isActive: true,
      baggagePolicy: { checkedBaggageKg: 23, cabinBaggageKg: 7, extraBaggagePrice: 200, maxExtraBags: 2 },
      cancellationPolicy: {
        refundable: true,
        tiers: [
          { daysBefore: 7, refundPercent: 100 },
          { daysBefore: 3, refundPercent: 50 },
          { daysBefore: 1, refundPercent: 20 },
        ],
      },
      ...extra,
    });
  }

  async function mkFlight(opts: { seats?: number; departInDays?: number; status?: string; airline?: any; from?: string; to?: string; durationH?: number } = {}) {
    const airline = opts.airline ?? (await mkAirline());
    const dep = inDays(opts.departInDays ?? 10);
    return flights.create({
      airlineId: airline._id,
      flightNumber: `TA${Math.floor(Math.random() * 9000 + 1000)}`,
      departureAirportCode: opts.from ?? 'CAI',
      arrivalAirportCode: opts.to ?? 'LXR',
      departureAt: dep,
      arrivalAt: new Date(dep.getTime() + (opts.durationH ?? 1) * 3_600_000),
      status: opts.status ?? 'SCHEDULED',
      cabins: [
        { cabinId: 'ECO', cabin: 'ECONOMY', price: 1000, totalSeats: opts.seats ?? 10, availableSeats: opts.seats ?? 10 },
        { cabinId: 'BIZ', cabin: 'BUSINESS', price: 2000, totalSeats: 5, availableSeats: 5 },
      ],
    });
  }

  const seatsLeft = async (flightId: any, cabinId = 'ECO') => {
    const f = await flights.findById(flightId).lean<any>();
    return f.cabins.find((c: any) => c.cabinId === cabinId).availableSeats as number;
  };

  const passenger = (n: number, over: Record<string, unknown> = {}) => ({
    firstName: 'John',
    lastName: `Smith${'abcdefghij'[n % 10]}`,
    passengerType: 'ADULT',
    dateOfBirth: '1990-01-01',
    passportNumber: `P${String(100000 + n)}`,
    ...over,
  });

  async function hold(userId: string, flight: any, passengerCount = 1, cabinId = 'ECO') {
    return post('/flight-bookings/hold', userId, { flightId: String(flight._id), cabinId, passengerCount });
  }

  /** hold + passenger details -> PENDING_PAYMENT booking */
  async function pending(userId: string, flight: any, pax = [passenger(Math.floor(Math.random() * 1e5))]) {
    const h = await hold(userId, flight, pax.length);
    expect(h.status).toBe(201);
    const res = await post('/flight-bookings', userId, { holdId: h.body.hold._id, passengers: pax });
    expect(res.status).toBe(201);
    return res.body.booking;
  }

  /** a CONFIRMED booking written straight to the DB (simulates "payment succeeded") */
  async function confirmed(userId: string, flight: any, count = 1, price = 1000) {
    await flights.updateOne({ _id: flight._id, 'cabins.cabinId': 'ECO' }, { $inc: { 'cabins.$.availableSeats': -count } });
    return bookings.create({
      userId,
      flightId: flight._id,
      cabinId: 'ECO',
      cabin: 'ECONOMY',
      passengerCount: count,
      unitPrice: price,
      agreedPrice: price * count,
      bookingReference: `T-${oid().slice(-8)}`,
      status: FlightBookingStatus.CONFIRMED,
      confirmedAt: new Date(),
      passengers: Array.from({ length: count }, (_, i) => ({
        ...passenger(Math.floor(Math.random() * 1e5) + i),
        dateOfBirth: new Date('1990-01-01'),
      })),
    });
  }

  // ======================================================================
  describe('POST /flight-bookings/hold (FLT-22)', () => {
    it('holds seats, decreases availability and sets a 10 minute expiry', async () => {
      const flight = await mkFlight();
      const res = await hold(oid(), flight, 2);
      expect(res.status).toBe(201);
      expect(res.body.hold.status).toBe('HELD');
      expect(res.body.hold.agreedPrice).toBe(2000);
      const ms = new Date(res.body.hold.holdExpiresAt).getTime() - Date.now();
      expect(ms).toBeGreaterThan(9 * 60_000);
      expect(ms).toBeLessThanOrEqual(10 * 60_000);
      expect(await seatsLeft(flight._id)).toBe(8);
    });

    it('never oversells: 10 users race for the LAST seat, exactly one wins', async () => {
      const flight = await mkFlight({ seats: 1 });
      const results = await Promise.all(Array.from({ length: 10 }, () => hold(oid(), flight, 1)));
      const ok = results.filter((r) => r.status === 201);
      const rejected = results.filter((r) => r.status !== 201);
      expect(ok).toHaveLength(1);
      expect(rejected.every((r) => r.status === 409)).toBe(true); // clean 409, never a 500
      expect(await seatsLeft(flight._id)).toBe(0);
      expect(await bookings.countDocuments({ status: 'HELD' })).toBe(1);
    });

    it('never oversells with groups: 20 users x 2 seats on a 10-seat cabin => exactly 5 holds', async () => {
      const flight = await mkFlight({ seats: 10 });
      const results = await Promise.all(Array.from({ length: 20 }, () => hold(oid(), flight, 2)));
      expect(results.filter((r) => r.status === 201)).toHaveLength(5);
      expect(results.filter((r) => r.status >= 500)).toHaveLength(0);
      expect(await seatsLeft(flight._id)).toBe(0);
    });

    it('the SAME user cannot grab seats twice on the same flight (parallel requests)', async () => {
      const flight = await mkFlight({ seats: 10 });
      const user = oid();
      const results = await Promise.all(Array.from({ length: 6 }, () => hold(user, flight, 1)));
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(results.filter((r) => r.status >= 500)).toHaveLength(0);
      expect(await seatsLeft(flight._id)).toBe(9);
      expect(await bookings.countDocuments({ status: 'HELD' })).toBe(1);
    });

    it('rejects a sequential second hold by the same user on the same flight', async () => {
      const flight = await mkFlight();
      const user = oid();
      expect((await hold(user, flight, 1)).status).toBe(201);
      const again = await hold(user, flight, 1);
      expect(again.status).toBe(409);
      expect(await seatsLeft(flight._id)).toBe(9);
    });

    it('allows the same user a new hold after the first one was cancelled', async () => {
      const flight = await mkFlight();
      const user = oid();
      const h = await hold(user, flight, 1);
      expect((await post(`/flight-bookings/${h.body.hold._id}/cancel`, user)).status).toBe(201);
      expect((await hold(user, flight, 1)).status).toBe(201);
      expect(await seatsLeft(flight._id)).toBe(9);
    });

    it.each([
      ['zero passengers', { passengerCount: 0 }],
      ['negative passengers', { passengerCount: -3 }],
      ['fractional passengers', { passengerCount: 1.5 }],
      ['string passengers', { passengerCount: 'two' }],
      ['more than 9 passengers', { passengerCount: 10 }],
      ['missing cabinId', { cabinId: undefined }],
      ['empty cabinId', { cabinId: '' }],
      ['unknown extra field', { hack: true }],
    ])('400 for %s and no seat is touched', async (_n, patch) => {
      const flight = await mkFlight();
      const body = { flightId: String(flight._id), cabinId: 'ECO', passengerCount: 1, ...patch };
      const res = await post('/flight-bookings/hold', oid(), body);
      expect(res.status).toBe(400);
      expect(await seatsLeft(flight._id)).toBe(10);
    });

    it('400 for a malformed flight id, 404 for an unknown flight, 404 for an unknown cabin', async () => {
      const flight = await mkFlight();
      expect((await post('/flight-bookings/hold', oid(), { flightId: 'abc', cabinId: 'ECO', passengerCount: 1 })).status).toBe(400);
      expect((await post('/flight-bookings/hold', oid(), { flightId: oid(), cabinId: 'ECO', passengerCount: 1 })).status).toBe(404);
      const noCabin = await post('/flight-bookings/hold', oid(), { flightId: String(flight._id), cabinId: 'NOPE', passengerCount: 1 });
      expect([404, 409]).toContain(noCabin.status);
      expect(await seatsLeft(flight._id)).toBe(10);
    });

    it('rejects more passengers than free seats and leaves availability unchanged', async () => {
      const flight = await mkFlight({ seats: 3 });
      expect((await hold(oid(), flight, 4)).status).toBe(409);
      expect(await seatsLeft(flight._id)).toBe(3);
    });

    it('cannot hold a cancelled flight, a departed flight, or a flight of an inactive airline', async () => {
      const cancelled = await mkFlight({ status: 'CANCELLED' });
      const departed = await mkFlight({ departInDays: -1 });
      const dead = await mkFlight({ airline: await mkAirline({ isActive: false }) });
      for (const f of [cancelled, departed, dead]) {
        const res = await hold(oid(), f, 1);
        expect(res.status).toBeGreaterThanOrEqual(400);
        expect(res.status).toBeLessThan(500);
        expect(await seatsLeft(f._id)).toBe(10);
      }
    });

    it('only travelers (USER role) can book: moderators and admins get 403, no token gets 401/403', async () => {
      const flight = await mkFlight();
      const body = { flightId: String(flight._id), cabinId: 'ECO', passengerCount: 1 };
      expect((await post('/flight-bookings/hold', oid(), body, Role.AIRLINE_MOD)).status).toBe(403);
      expect((await post('/flight-bookings/hold', oid(), body, Role.HOTEL_MOD)).status).toBe(403);
      expect((await post('/flight-bookings/hold', oid(), body, Role.ADMIN)).status).toBe(403);
      const anon = await request(app.getHttpServer()).post('/flight-bookings/hold').send(body);
      expect([401, 403]).toContain(anon.status);
      expect(await seatsLeft(flight._id)).toBe(10);
    });
  });

  // ======================================================================
  describe('POST /flight-bookings (passengers, baggage, summary: FLT-19, FLT-21)', () => {
    it('saves passengers, moves the hold to PENDING_PAYMENT and returns the price summary', async () => {
      const flight = await mkFlight();
      const user = oid();
      const booking = await pending(user, flight, [passenger(1), passenger(2)]);
      expect(booking.status).toBe('PENDING_PAYMENT');
      expect(booking.passengers).toHaveLength(2);
      expect(booking.agreedPrice).toBe(2000);
      expect(booking.bookingReference).toMatch(/^A7F-/);
    });

    it('baggage: the free checked bag is free, extra bags are charged with the airline price', async () => {
      const flight = await mkFlight();
      const user = oid();
      const h = await hold(user, flight, 1);
      const res = await post('/flight-bookings', user, {
        holdId: h.body.hold._id,
        passengers: [passenger(1, { baggage: { checkedBags: 3, cabinBags: 1, extraBaggageKg: 0 } })],
      });
      expect(res.status).toBe(201);
      // 1 free + 2 extra bags x 200 = 400 on top of the 1000 fare
      expect(res.body.booking.agreedPrice).toBe(1400);
    });

    it('baggage: more than the airline maximum of extra bags is refused', async () => {
      const flight = await mkFlight();
      const user = oid();
      const h = await hold(user, flight, 1);
      const res = await post('/flight-bookings', user, {
        holdId: h.body.hold._id,
        passengers: [passenger(1, { baggage: { checkedBags: 4, cabinBags: 1, extraBaggageKg: 0 } })], // 1 free + 3 extra > max 2
      });
      expect(res.status).toBe(400);
      expect((await bookings.findById(h.body.hold._id).lean<any>()).status).toBe('HELD');
    });

    it("another user's hold is invisible (404) and stays untouched", async () => {
      const flight = await mkFlight();
      const owner = oid();
      const h = await hold(owner, flight, 1);
      const res = await post('/flight-bookings', oid(), { holdId: h.body.hold._id, passengers: [passenger(1)] });
      expect(res.status).toBe(404);
      expect((await bookings.findById(h.body.hold._id).lean<any>()).status).toBe('HELD');
    });

    it('submitting the passengers twice: second call is 409 and nothing changes', async () => {
      const flight = await mkFlight();
      const user = oid();
      const h = await hold(user, flight, 1);
      const body = { holdId: h.body.hold._id, passengers: [passenger(1)] };
      expect((await post('/flight-bookings', user, body)).status).toBe(201);
      expect((await post('/flight-bookings', user, body)).status).toBe(409);
    });

    it('the same hold submitted in parallel only succeeds once', async () => {
      const flight = await mkFlight();
      const user = oid();
      const h = await hold(user, flight, 1);
      const body = { holdId: h.body.hold._id, passengers: [passenger(1)] };
      const rs = await Promise.all(Array.from({ length: 5 }, () => post('/flight-bookings', user, body)));
      expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
      expect(rs.filter((r) => r.status >= 500)).toHaveLength(0);
    });

    it('an expired hold cannot receive passengers', async () => {
      const flight = await mkFlight();
      const user = oid();
      const h = await hold(user, flight, 1);
      await bookings.updateOne({ _id: h.body.hold._id }, { $set: { holdExpiresAt: new Date(Date.now() - 1000) } });
      const res = await post('/flight-bookings', user, { holdId: h.body.hold._id, passengers: [passenger(1)] });
      expect(res.status).toBe(409);
    });

    it.each([
      ['passenger count differs from held seats', (p: any[]) => [...p, passenger(9)], 400],
      ['invalid passenger type for the age', () => [passenger(1, { passengerType: 'CHILD' })], 400],
      ['future birth date', () => [passenger(1, { dateOfBirth: '2999-01-01' })], 400],
      ['bad passport', () => [passenger(1, { passportNumber: '!!' })], 400],
      ['numeric first name', () => [passenger(1, { firstName: '12345' })], 400],
      ['unknown passenger type', () => [passenger(1, { passengerType: 'ALIEN' })], 400],
      ['negative bags', () => [passenger(1, { baggage: { checkedBags: -1 } })], 400],
    ])('400 when %s', async (_n, make: any) => {
      const flight = await mkFlight();
      const user = oid();
      const h = await hold(user, flight, 1);
      const res = await post('/flight-bookings', user, { holdId: h.body.hold._id, passengers: make([passenger(1)]) });
      expect(res.status).toBe(400);
    });

    it('400 for the same passport twice in one booking and for an infant without an adult', async () => {
      const flight = await mkFlight();
      const user = oid();
      const h = await hold(user, flight, 2);
      const dup = await post('/flight-bookings', user, { holdId: h.body.hold._id, passengers: [passenger(1), passenger(2, { passportNumber: passenger(1).passportNumber })] });
      expect(dup.status).toBe(400);
      const noAdult = await post('/flight-bookings', user, {
        holdId: h.body.hold._id,
        passengers: [passenger(1, { passengerType: 'INFANT', dateOfBirth: new Date(Date.now() - 200 * DAY).toISOString().slice(0, 10) }), passenger(2, { passengerType: 'INFANT', dateOfBirth: new Date(Date.now() - 200 * DAY).toISOString().slice(0, 10) })],
      });
      expect(noAdult.status).toBe(400);
    });

    it('the same passport cannot be booked twice on the same flight, even by two accounts', async () => {
      const flight = await mkFlight();
      await pending(oid(), flight, [passenger(7)]);
      const other = oid();
      const h = await hold(other, flight, 1);
      const res = await post('/flight-bookings', other, { holdId: h.body.hold._id, passengers: [passenger(7)] });
      expect(res.status).toBe(409);
    });

    it('the same passport cannot be on two overlapping flights', async () => {
      const a = await mkFlight({ departInDays: 10, durationH: 3 });
      const b = await mkFlight({ departInDays: 10, durationH: 3, from: 'LXR', to: 'CAI' });
      await bookings.deleteMany({});
      await pending(oid(), a, [passenger(8)]);
      const u2 = oid();
      const h = await hold(u2, b, 1);
      const res = await post('/flight-bookings', u2, { holdId: h.body.hold._id, passengers: [passenger(8)] });
      expect(res.status).toBe(409);
    });

    it('RACE: two accounts submit the SAME passport on the same flight at the same moment => only one wins', async () => {
      const flight = await mkFlight();
      const users = [oid(), oid(), oid(), oid()];
      const holds = await Promise.all(users.map((u) => hold(u, flight, 1)));
      expect(holds.every((h) => h.status === 201)).toBe(true);
      const rs = await Promise.all(
        users.map((u, i) => post('/flight-bookings', u, { holdId: holds[i].body.hold._id, passengers: [passenger(55)] })),
      );
      expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
      expect(rs.filter((r) => r.status >= 500)).toHaveLength(0);
      expect(await bookings.countDocuments({ status: 'PENDING_PAYMENT', 'passengers.passportNumber': 'P100055' })).toBe(1);
    });
  });

  // ======================================================================
  describe('reading bookings and the e-ticket (FLT-23, FLT-25)', () => {
    it('lists only my bookings', async () => {
      const flight = await mkFlight();
      const me = oid();
      const other = oid();
      await pending(me, flight);
      await pending(other, flight);
      const res = await get('/flight-bookings', me);
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
    });

    it("cannot read someone else's booking (404) and bad ids are 400", async () => {
      const flight = await mkFlight();
      const me = oid();
      const b = await pending(me, flight);
      expect((await get(`/flight-bookings/${b._id}`, oid())).status).toBe(404);
      expect((await get(`/flight-bookings/${b._id}`, me)).status).toBe(200);
      expect((await get('/flight-bookings/not-an-id', me)).status).toBe(400);
      expect((await get(`/flight-bookings/${oid()}`, me)).status).toBe(404);
    });

    it('e-ticket exists only for CONFIRMED bookings of the owner', async () => {
      const flight = await mkFlight();
      const me = oid();
      const pend = await pending(me, flight);
      const notConfirmed = await get(`/flight-bookings/${pend._id}/e-ticket`, me);
      expect(notConfirmed.status).toBeGreaterThanOrEqual(400);
      expect(notConfirmed.status).toBeLessThan(500);

      const conf = await confirmed(me, flight);
      const ok = await get(`/flight-bookings/${conf._id}/e-ticket`, me);
      expect(ok.status).toBe(200);
      expect(ok.body.bookingReference).toBe(conf.bookingReference);
      expect(ok.body.ticketType).toBe('E-TICKET');

      expect((await get(`/flight-bookings/${conf._id}/e-ticket`, oid())).status).toBe(404);
      const cancelledOne = await confirmed(me, flight);
      await bookings.updateOne({ _id: cancelledOne._id }, { status: 'CANCELLED' });
      expect((await get(`/flight-bookings/${cancelledOne._id}/e-ticket`, me)).status).toBeGreaterThanOrEqual(400);
    });
  });

  // ======================================================================
  describe('confirm() used by the Stripe webhook (PAY-01)', () => {
    it('confirms a paid pending booking, keeps the seats and removes the hold expiry', async () => {
      const flight = await mkFlight();
      const b = await pending(oid(), flight);
      const res = await service.confirm(b._id);
      expect(res.status).toBe('CONFIRMED');
      expect(res.holdExpiresAt).toBeUndefined();
      expect(await seatsLeft(flight._id)).toBe(9);
    });

    it('is idempotent: Stripe re-sending the webhook does not throw', async () => {
      const flight = await mkFlight();
      const b = await pending(oid(), flight);
      await service.confirm(b._id);
      await expect(service.confirm(b._id)).resolves.toMatchObject({ status: 'CONFIRMED' });
    });

    it('refuses a booking whose hold expired, a cancelled booking, an unknown id and a bad id', async () => {
      const flight = await mkFlight();
      const b = await pending(oid(), flight);
      await bookings.updateOne({ _id: b._id }, { holdExpiresAt: new Date(Date.now() - 1000) });
      await expect(service.confirm(b._id)).rejects.toMatchObject({ status: 409 });
      await bookings.updateOne({ _id: b._id }, { status: 'CANCELLED' });
      await expect(service.confirm(b._id)).rejects.toMatchObject({ status: 409 });
      await expect(service.confirm(oid())).rejects.toBeDefined();
      await expect(service.confirm('zzz')).rejects.toMatchObject({ status: 400 });
    });

    it('a HELD booking (no passenger details yet) can never be confirmed', async () => {
      const flight = await mkFlight();
      const h = await hold(oid(), flight, 1);
      await expect(service.confirm(h.body.hold._id)).rejects.toMatchObject({ status: 409 });
    });
  });

  // ======================================================================
  describe('POST /flight-bookings/:id/cancel (FLT-26)', () => {
    it.each([
      ['more than 7 days before departure', 7.5, 1000],
      ['5 days before departure', 5.5, 500],
      ['2 days before departure', 2.5, 200],
      ['12 hours before departure', 0.5, 0],
    ])('refund follows the airline tiers: %s', async (_n, days, expected) => {
      const flight = await mkFlight({ departInDays: days as number });
      const me = oid();
      const b = await confirmed(me, flight, 1, 1000);
      const res = await post(`/flight-bookings/${b._id}/cancel`, me);
      expect(res.status).toBe(201);
      expect(res.body.status).toBe('CANCELLED');
      expect(res.body.refundAmount).toBe(expected);
      expect(await seatsLeft(flight._id)).toBe(10); // seat returned
      if (expected > 0) expect(refunds.issueForBooking).toHaveBeenCalledWith(BookingType.FLIGHT, String(b._id), expected);
      else expect(refunds.issueForBooking).not.toHaveBeenCalled();
    });

    it("cannot cancel someone else's booking (404)", async () => {
      const flight = await mkFlight();
      const b = await confirmed(oid(), flight);
      const res = await post(`/flight-bookings/${b._id}/cancel`, oid());
      expect(res.status).toBe(404);
      expect((await bookings.findById(b._id).lean<any>()).status).toBe('CONFIRMED');
      expect(await seatsLeft(flight._id)).toBe(9);
    });

    it('cancelling twice: the second call is rejected and seats/refund are not duplicated', async () => {
      const flight = await mkFlight({ departInDays: 8 });
      const me = oid();
      const b = await confirmed(me, flight);
      expect((await post(`/flight-bookings/${b._id}/cancel`, me)).status).toBe(201);
      const again = await post(`/flight-bookings/${b._id}/cancel`, me);
      expect(again.status).toBe(409);
      expect(await seatsLeft(flight._id)).toBe(10);
      expect(refunds.issueForBooking).toHaveBeenCalledTimes(1);
    });

    it('RACE: 5 simultaneous cancels return the seats once and refund once', async () => {
      const flight = await mkFlight({ departInDays: 8 });
      const me = oid();
      const b = await confirmed(me, flight, 2, 1000);
      const rs = await Promise.all(Array.from({ length: 5 }, () => post(`/flight-bookings/${b._id}/cancel`, me)));
      expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
      expect(rs.filter((r) => r.status >= 500)).toHaveLength(0);
      expect(await seatsLeft(flight._id)).toBe(10);
      expect(refunds.issueForBooking).toHaveBeenCalledTimes(1);
    });

    it('cannot cancel a booking of a flight that already departed', async () => {
      const flight = await mkFlight({ departInDays: -1 });
      const me = oid();
      const b = await confirmed(me, flight);
      const res = await post(`/flight-bookings/${b._id}/cancel`, me);
      expect(res.status).toBe(400);
      expect((await bookings.findById(b._id).lean<any>()).status).toBe('CONFIRMED');
    });

    it('cancelling an unpaid HELD / PENDING_PAYMENT booking frees the seats with no refund', async () => {
      const flight = await mkFlight();
      const me = oid();
      const h = await hold(me, flight, 2);
      expect(await seatsLeft(flight._id)).toBe(8);
      expect((await post(`/flight-bookings/${h.body.hold._id}/cancel`, me)).status).toBe(201);
      expect(await seatsLeft(flight._id)).toBe(10);

      const flight2 = await mkFlight();
      const p = await pending(me, flight2, [passenger(31), passenger(32)]);
      const res = await post(`/flight-bookings/${p._id}/cancel`, me);
      expect(res.status).toBe(201);
      expect(res.body.refundAmount).toBe(0);
      expect(await seatsLeft(flight2._id)).toBe(10);
      expect(refunds.issueForBooking).not.toHaveBeenCalled();
    });

    it('an EXPIRED booking cannot be cancelled again', async () => {
      const flight = await mkFlight();
      const me = oid();
      const b = await confirmed(me, flight);
      await bookings.updateOne({ _id: b._id }, { status: 'EXPIRED' });
      expect((await post(`/flight-bookings/${b._id}/cancel`, me)).status).toBe(409);
    });

    it('the cancellation still succeeds when the refund provider fails', async () => {
      refunds.issueForBooking.mockRejectedValue(new Error('stripe down'));
      const flight = await mkFlight({ departInDays: 8 });
      const me = oid();
      const b = await confirmed(me, flight);
      const res = await post(`/flight-bookings/${b._id}/cancel`, me);
      expect(res.status).toBe(201);
      expect(res.body.status).toBe('CANCELLED');
    });
  });

  // ======================================================================
  describe('hold expiry cron (FLT-22)', () => {
    it('expires old HELD and PENDING_PAYMENT bookings and returns their seats exactly once', async () => {
      const flight = await mkFlight();
      const a = await hold(oid(), flight, 2);
      const b = await pending(oid(), flight, [passenger(41), passenger(42)]);
      expect(await seatsLeft(flight._id)).toBe(6);
      const past = new Date(Date.now() - 60_000);
      await bookings.updateMany({ _id: { $in: [a.body.hold._id, b._id] } }, { holdExpiresAt: past });

      await Promise.all([service.expireHolds(), service.expireHolds(), service.expireHolds()]);
      await service.expireHolds();

      expect(await seatsLeft(flight._id)).toBe(10);
      expect(await bookings.countDocuments({ status: 'EXPIRED' })).toBe(2);
    });

    it('does not touch live holds or confirmed bookings', async () => {
      const flight = await mkFlight();
      await hold(oid(), flight, 1);
      const c = await confirmed(oid(), flight);
      await service.expireHolds();
      expect(await seatsLeft(flight._id)).toBe(8);
      expect((await bookings.findById(c._id).lean<any>()).status).toBe('CONFIRMED');
    });

    it('seats freed by expiry can be booked again', async () => {
      const flight = await mkFlight({ seats: 1 });
      const first = await hold(oid(), flight, 1);
      expect((await hold(oid(), flight, 1)).status).toBe(409);
      await bookings.updateOne({ _id: first.body.hold._id }, { holdExpiresAt: new Date(Date.now() - 1000) });
      await service.expireHolds();
      expect((await hold(oid(), flight, 1)).status).toBe(201);
    });

    it('a confirm racing with the expiry job leaves a consistent state', async () => {
      for (let i = 0; i < 5; i++) {
        const flight = await mkFlight({ seats: 3 });
        const b = await pending(oid(), flight);
        await bookings.updateOne({ _id: b._id }, { holdExpiresAt: new Date(Date.now() + 150) });
        await new Promise((r) => setTimeout(r, 140));
        await Promise.allSettled([service.confirm(b._id), service.expireHolds()]);
        const after = await bookings.findById(b._id).lean<any>();
        const seats = await seatsLeft(flight._id);
        if (after.status === 'CONFIRMED') expect(seats).toBe(2);
        else {
          expect(after.status).toBe('EXPIRED');
          expect(seats).toBe(3);
        }
      }
    });
  });

  // ======================================================================
  describe('airline cancels a flight (FLT-06 hook)', () => {
    it('cancels every active booking, refunds confirmed ones in full and notifies travelers', async () => {
      const flight = await mkFlight({ departInDays: 1.5 }); // normally 0% refund
      const me = oid();
      const b = await confirmed(me, flight, 1, 1000);
      const res = await service.cancelForFlight(String(flight._id), 'TA1');
      expect(res.bookingsCancelled).toBe(1);
      const after = await bookings.findById(b._id).lean<any>();
      expect(after.status).toBe('CANCELLED');
      expect(after.refundAmount).toBe(1000);
      expect(notifications.create).toHaveBeenCalledWith(String(me), 'FLIGHT_CANCELLED', expect.any(String));
    });
  });
});
