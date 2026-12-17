import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Inject,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ClientSession, Connection, Model, Types } from 'mongoose';
import { randomUUID } from 'crypto';
import { AuthUser } from '../common/auth-user.interface';
import { Airline, AirlineDocument } from '../flights/schemas/airline.schema';
import { Flight, FlightDocument } from '../flights/schemas/flight.schema';
import { RefundsService } from '../payments/refunds.service';
import { BookingType } from '../payments/booking-type.enum';
import { calculateRefundAmount, calculateRefundPercent, CancellationTier, daysUntil } from '../payments/refund-policy.util';
import { NotificationsService } from '../notifications/notifications.service';

// userId may be stored as an ObjectId or as a string (schema type resolves to Mixed), so match both forms
const sameUser = (userId: string) => ({ $in: [userId, new Types.ObjectId(userId)] as any[] });
const isDuplicateKey = (error: unknown) => (error as { code?: number })?.code === 11000;
// A traveler needs at least this long between landing and the next take-off (FLT overlap rule)
export const MIN_CONNECTION_MINUTES = 60;
import { CreateFlightBookingDto } from './dto/create-flight-booking.dto';
import { checkPassengers } from './passenger-rules';
import { priceBaggage } from './baggage-rules';
import { CreateFlightHoldDto } from './dto/create-flight-hold.dto';
import {
  FlightBooking,
  FlightBookingDocument,
  FlightBookingStatus,
} from './schemas/flight-booking.schema';

@Injectable()
export class FlightBookingsService {
  private readonly logger = new Logger(FlightBookingsService.name);
  // The hold duration can be changed without changing code.
  private readonly holdDurationMinutes = Math.max(
    1,
    Number(process.env.FLIGHT_HOLD_DURATION_MINUTES ?? 10) || 10,
  );

  constructor(
    @InjectModel(FlightBooking.name)
    private readonly bookings: Model<FlightBookingDocument>,
    @InjectModel(Flight.name)
    private readonly flights: Model<FlightDocument>,
    @InjectModel(Airline.name)
    private readonly airlines: Model<AirlineDocument>,
    @InjectConnection()
    private readonly connection: Connection,
    @Inject(forwardRef(() => RefundsService))
    private readonly refunds: RefundsService,
    @Optional()
    private readonly notifications?: NotificationsService,
  ) {}

  async createHold(dto: CreateFlightHoldDto, user: AuthUser) {
    if (!Types.ObjectId.isValid(dto.flightId)) {
      throw new BadRequestException('Invalid flight id');
    }
    const target = await this.flights.findById(dto.flightId).select('airlineId').lean();
    if (!target) throw new NotFoundException('Flight not found');
    const airline = await this.airlines.findById(target.airlineId).select('isActive').lean();
    if (!airline || !airline.isActive) throw new NotFoundException('Active airline not found');

    // Holds that already timed out must never block a traveler: free them right now instead of waiting for the cron.
    await this.expireHolds(dto.flightId);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.holdDurationMinutes * 60_000);
    let booking: FlightBookingDocument | null;
    try {
      // seats decrease and the hold is created in ONE transaction: both happen or neither does
      booking = await this.connection.transaction(async (session) => {
        // atomic "check and decrease": two travelers can never take the same last seat
        const flight = await this.flights.findOneAndUpdate(
          {
            _id: dto.flightId,
            departureAt: { $gt: now },
            status: { $ne: 'CANCELLED' },
            cabins: { $elemMatch: { cabinId: dto.cabinId, availableSeats: { $gte: dto.passengerCount } } },
          },
          { $inc: { 'cabins.$.availableSeats': -dto.passengerCount } },
          { returnDocument: 'after', session },
        );
        if (!flight) return null;
        const cabin = flight.cabins.find((item) => item.cabinId === dto.cabinId);
        if (!cabin) return null;
        const [created] = await this.bookings.create(
          [
            {
              userId: new Types.ObjectId(user.userId),
              flightId: flight._id,
              cabinId: cabin.cabinId,
              cabin: cabin.cabin,
              passengerCount: dto.passengerCount,
              unitPrice: cabin.price,
              baggageFee: 0,
              agreedPrice: cabin.price * dto.passengerCount,
              bookingReference: `A7F-${randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`,
              status: FlightBookingStatus.HELD,
              holdExpiresAt: expiresAt,
              passengers: [],
            },
          ],
          { session },
        );
        return created;
      });
    } catch (error) {
      if (isDuplicateKey(error)) {
        // the unique index "one live hold per traveler per flight" fired; the transaction rolled the seats back
        throw new ConflictException(
          'You already have an active hold or an unpaid booking on this flight. Complete payment or cancel it first.',
        );
      }
      throw error;
    }
    if (!booking) await this.explainHoldFailure(dto, now);
    return {
      message: 'Seats held successfully',
      hold: booking,
      expiresAt,
      holdDurationMinutes: this.holdDurationMinutes,
    };
  }

  /** The seat update matched nothing: tell the traveler exactly why (404 vs 409). */
  private async explainHoldFailure(dto: CreateFlightHoldDto, now: Date): Promise<never> {
    const flight = await this.flights.findById(dto.flightId).lean();
    if (!flight) throw new NotFoundException('Flight not found');
    if (flight.status === 'CANCELLED') throw new ConflictException('This flight was cancelled');
    if (flight.departureAt.getTime() <= now.getTime()) throw new ConflictException('This flight has already departed');
    const cabin = flight.cabins.find((item) => item.cabinId === dto.cabinId);
    if (!cabin) throw new NotFoundException('Cabin not found on this flight');
    throw new ConflictException(
      cabin.availableSeats > 0
        ? `Only ${cabin.availableSeats} seat(s) left in this cabin`
        : 'This cabin is sold out',
    );
  }

  /**
   * One person cannot be on two flights at the same time. Refuse passenger details when a passport
   * is already on an active booking (CONFIRMED, or PENDING_PAYMENT whose hold has not expired),
   * by any account, for a flight whose time overlaps this one or is less than MIN_CONNECTION_MINUTES
   * away from it. This also covers the same person on the same flight twice.
   */
  async assertPassengersFree(
    passports: string[],
    target: { _id: unknown; departureAt: Date; arrivalAt: Date },
    holdId: Types.ObjectId,
    now: Date,
    session?: ClientSession,
  ) {
    const gapMs = MIN_CONNECTION_MINUTES * 60_000;
    const nearby = await this.flights
      .find({
        status: { $ne: 'CANCELLED' },
        departureAt: { $lt: new Date(target.arrivalAt.getTime() + gapMs) },
        arrivalAt: { $gt: new Date(target.departureAt.getTime() - gapMs) },
      })
      .select('flightNumber departureAirportCode arrivalAirportCode departureAt arrivalAt')
      .session(session ?? null)
      .lean();
    if (!nearby.length) return;

    const clash = await this.bookings
      .findOne({
        _id: { $ne: holdId },
        flightId: { $in: nearby.flatMap((f) => [f._id, String(f._id)]) as any[] },
        'passengers.passportNumber': { $in: passports },
        $or: [
          { status: FlightBookingStatus.CONFIRMED },
          { status: FlightBookingStatus.PENDING_PAYMENT, holdExpiresAt: { $gt: now } },
        ],
      })
      .select('flightId passengers')
      .session(session ?? null)
      .lean<{ flightId: unknown; passengers: { firstName: string; lastName: string; passportNumber: string }[] }>();
    if (!clash) return;

    const flight = nearby.find((f) => String(f._id) === String(clash.flightId))!;
    const person = clash.passengers.find((p) => passports.includes(p.passportNumber));
    const name = person ? `${person.firstName} ${person.lastName} (passport ${person.passportNumber})` : 'A passenger';
    const when = (d: Date) => d.toISOString().slice(0, 16).replace('T', ' ');
    const other = `flight ${flight.flightNumber} (${flight.departureAirportCode} → ${flight.arrivalAirportCode}, ${when(flight.departureAt)}–${when(flight.arrivalAt)} UTC)`;
    if (String(flight._id) === String(target._id)) {
      throw new ConflictException(`${name} is already booked on this flight.`);
    }
    const overlaps = flight.departureAt < target.arrivalAt && flight.arrivalAt > target.departureAt;
    throw new ConflictException(
      overlaps
        ? `${name} is already booked on ${other}, which is in the air at the same time. One person cannot be on two flights at once.`
        : `${name} is already booked on ${other}, less than ${MIN_CONNECTION_MINUTES} minutes from this flight. ` +
          'Leave at least 1 hour between landing and the next flight.',
    );
  }

  async createBooking(dto: CreateFlightBookingDto, user: AuthUser) {
    if (!Types.ObjectId.isValid(dto.holdId)) {
      throw new BadRequestException('Invalid hold id');
    }
    const now = new Date();
    const hold = await this.bookings.findOne({ _id: dto.holdId, userId: sameUser(user.userId) });
    if (!hold) throw new NotFoundException('Flight hold not found');
    if (hold.passengerCount !== dto.passengers.length) {
      throw new BadRequestException('Passenger details count must match the held seat count');
    }
    if (hold.status !== FlightBookingStatus.HELD || !hold.holdExpiresAt || hold.holdExpiresAt <= now) {
      throw new ConflictException('This hold is no longer active or has already been used');
    }
    const target = await this.flights.findById(hold.flightId).select('departureAt arrivalAt airlineId').lean();
    if (!target) throw new NotFoundException('Flight not found');
    if (target.departureAt.getTime() <= now.getTime()) {
      throw new ConflictException('This flight has already departed');
    }
    const passengers = checkPassengers(dto.passengers, target.departureAt, now);
    const passports = passengers.map((p) => p.passportNumber);

    // FLT-08 / FLT-21: bags are priced with the airline policy and added to the fare
    const airline = await this.airlines.findById(target.airlineId).select('baggagePolicy').lean();
    const baggageFee = priceBaggage(passengers, airline?.baggagePolicy);

    // Serialize everybody who uses one of these passports: without it two requests could both see
    // "passport is free" and both book it. Touching the same lock document makes MongoDB abort one
    // transaction and retry it, so the retry already sees the other booking.
    await this.ensurePassportLocks(passports);
    const booking = await this.connection.transaction(async (session) => {
      for (const passport of [...passports].sort()) {
        await this.passportLocks().updateOne({ _id: passport as any }, { $inc: { n: 1 } }, { session });
      }
      await this.assertPassengersFree(passports, target, hold._id, now, session);
      const updated = await this.bookings.findOneAndUpdate(
        {
          _id: dto.holdId,
          userId: sameUser(user.userId),
          status: FlightBookingStatus.HELD,
          holdExpiresAt: { $gt: new Date() },
          passengerCount: dto.passengers.length,
        },
        {
          $set: {
            passengers: passengers.map((passenger) => ({
              ...passenger,
              dateOfBirth: new Date(passenger.dateOfBirth),
              baggage: {
                checkedBags: passenger.baggage?.checkedBags ?? 0,
                cabinBags: passenger.baggage?.cabinBags ?? 1,
                extraBaggageKg: passenger.baggage?.extraBaggageKg ?? 0,
              },
            })),
            baggageFee,
            agreedPrice: hold.unitPrice * hold.passengerCount + baggageFee,
            status: FlightBookingStatus.PENDING_PAYMENT,
          },
        },
        { returnDocument: 'after', runValidators: true, session },
      );
      if (!updated) {
        // the hold expired or was used between the checks above and this update
        throw new ConflictException('This hold is no longer active or has already been used');
      }
      return updated;
    });
    return {
      message: 'Passenger details saved. Booking is awaiting payment confirmation.',
      booking,
    };
  }

  private passportLocks() {
    return this.connection.collection('flightpassportlocks');
  }

  private async ensurePassportLocks(passports: string[]) {
    for (const passport of passports) {
      try {
        await this.passportLocks().updateOne({ _id: passport as any }, { $setOnInsert: { n: 0 } }, { upsert: true });
      } catch (error) {
        if (!isDuplicateKey(error)) throw error; // another request created it first: fine
      }
    }
  }

  async getMyBookings(userId: string) {
    return this.bookings.find({ userId: sameUser(userId) }).sort({ createdAt: -1 }).populate('flightId').lean();
  }

  async getBooking(id: string, userId: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid booking id');
    const booking = await this.bookings.findOne({ _id: id, userId: sameUser(userId) }).populate('flightId').lean();
    if (!booking) throw new NotFoundException('Flight booking not found');
    return booking;
  }

  async getETicket(id: string, userId: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid booking id');
    const booking = await this.bookings.findOne({ _id: id, userId: sameUser(userId) }).populate('flightId').lean();
    if (!booking) throw new NotFoundException('Flight booking not found');
    if (booking.status !== FlightBookingStatus.CONFIRMED) {
      throw new ConflictException(`The e-ticket is only available for CONFIRMED bookings (this booking is ${booking.status})`);
    }
    return {
      ticketType: 'E-TICKET',
      bookingReference: booking.bookingReference,
      passengerNames: booking.passengers.map((p) => `${p.firstName} ${p.lastName}`),
      // FLT-28 (optional): the chosen seat of each passenger, or null
      passengerSeats: booking.passengers.map((p) => ({ name: `${p.firstName} ${p.lastName}`, seat: p.seat ?? null })),
      cabin: booking.cabin,
      passengerCount: booking.passengerCount,
      agreedPrice: booking.agreedPrice,
      flight: booking.flightId,
      issuedAt: booking.confirmedAt,
    };
  }

  /** Returns distinct users with confirmed bookings on the specified flights. */
  async findConfirmedUserIdsForFlights(
    flightIds: Types.ObjectId[],
  ): Promise<string[]> {
    if (flightIds.length === 0) return [];

    const userIds = await this.bookings.distinct('userId', {
      flightId: { $in: flightIds },
      status: FlightBookingStatus.CONFIRMED,
    });

    return [...new Set(userIds.map((id) => String(id)))];
  }

  async confirm(bookingId: string) {
    if (!Types.ObjectId.isValid(bookingId)) throw new BadRequestException('Invalid booking id');
    const booking = await this.bookings.findOneAndUpdate(
      {
        _id: bookingId,
        status: FlightBookingStatus.PENDING_PAYMENT,
        holdExpiresAt: { $gt: new Date() },
      },
      { $set: { status: FlightBookingStatus.CONFIRMED, confirmedAt: new Date() }, $unset: { holdExpiresAt: 1 } },
      { returnDocument: 'after' },
    );
    if (booking) return booking;
    // Stripe may send the same webhook twice: confirming an already confirmed booking is not an error
    const existing = await this.bookings.findById(bookingId);
    if (existing?.status === FlightBookingStatus.CONFIRMED) return existing;
    throw new ConflictException('Booking is not awaiting payment or its hold has expired');
  }

  async cancel(bookingId: string) {
    return this.cancelAndRefund(bookingId);
  }

  async cancelBooking(id: string, userId: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid booking id');
    const booking = await this.bookings.findOne({ _id: id, userId: sameUser(userId) });
    if (!booking) throw new NotFoundException('Flight booking not found');
    // strict: the traveler asking to cancel something already cancelled/expired gets a clear 409
    return this.cancelAndRefund(id, false, true);
  }

  private async cancelAndRefund(id: string, byAirline = false, strict = false) {
    const cancelled = await this.cancelById(id, byAirline, strict);
    if (cancelled.refundAmount > 0) {
      try {
        const refund = await this.refunds.issueForBooking(
          BookingType.FLIGHT,
          id,
          cancelled.refundAmount,
        );
        return { ...cancelled.toObject(), refund };
      } catch (error) {
        // The cancellation is already committed. Do not report it as failed just
        // because the external refund provider or payment lookup is unavailable.
        this.logger.error(
          `Flight booking ${id} was cancelled, but its refund could not be initiated: ${String(error)}`,
        );
        return {
          ...cancelled.toObject(),
          refund: {
            status: 'FAILED',
            amount: cancelled.refundAmount,
            message: 'Booking cancelled, but the refund could not be initiated. Please contact support.',
          },
        };
      }
    }
    return { ...cancelled.toObject(), refund: null };
  }

  /**
   * FLT-06: the airline cancelled the flight. Every active booking on it is cancelled; confirmed
   * ones get a full refund whatever the policy says, and each traveler gets an in-app notification.
   */
  async cancelForFlight(flightId: string, flightLabel: string) {
    const active = await this.bookings
      .find({
        flightId: { $in: [flightId, new Types.ObjectId(flightId)] as any[] },
        status: { $in: [FlightBookingStatus.CONFIRMED, FlightBookingStatus.HELD, FlightBookingStatus.PENDING_PAYMENT] },
      })
      .select('_id userId status bookingReference')
      .lean();
    let cancelled = 0;
    for (const b of active) {
      try {
        const result = (await this.cancelAndRefund(String(b._id), true)) as { refundAmount?: number };
        cancelled += 1;
        const message =
          b.status === FlightBookingStatus.CONFIRMED
            ? `The airline cancelled flight ${flightLabel}. Your booking ${b.bookingReference} is cancelled and fully refunded (${result.refundAmount ?? 0} EGP).`
            : `The airline cancelled flight ${flightLabel}. Your unpaid booking ${b.bookingReference} was released.`;
        await this.notifications?.create(String(b.userId), 'FLIGHT_CANCELLED', message);
      } catch (error) {
        this.logger.error(`Could not cancel booking ${String(b._id)} of cancelled flight ${flightId}: ${String(error)}`);
      }
    }
    return { bookingsCancelled: cancelled };
  }

  /** In-app notification to everyone holding an active booking on the flight (e.g. schedule change). */
  async notifyFlightPassengers(flightId: string, type: string, message: string) {
    const userIds = await this.bookings.distinct('userId', {
      flightId: { $in: [flightId, new Types.ObjectId(flightId)] as any[] },
      status: { $in: [FlightBookingStatus.CONFIRMED, FlightBookingStatus.PENDING_PAYMENT] },
    });
    await Promise.all(userIds.map((u) => this.notifications?.create(String(u), type, message)));
    return userIds.length;
  }

  async hasActiveBookings(flightId: string) {
    return Boolean(
      await this.bookings.exists({
        flightId: { $in: [flightId, new Types.ObjectId(flightId)] as any[] },
        status: { $in: [FlightBookingStatus.CONFIRMED, FlightBookingStatus.HELD, FlightBookingStatus.PENDING_PAYMENT] },
      }),
    );
  }

  private async cancelById(id: string, byAirline = false, strict = false) {
    const session = await this.connection.startSession();
    const cancellationResult: { booking: FlightBookingDocument | null } = { booking: null };
    try {
      await session.withTransaction(async () => {
        const booking = await this.bookings.findById(id).session(session);
        if (!booking) throw new NotFoundException('Flight booking not found');
        if ([FlightBookingStatus.CANCELLED, FlightBookingStatus.EXPIRED].includes(booking.status)) {
          if (strict) {
            throw new ConflictException(`This booking is already ${booking.status.toLowerCase()}`);
          }
          cancellationResult.booking = booking;
          return;
        }
        const wasConfirmed = booking.status === FlightBookingStatus.CONFIRMED;
        if (wasConfirmed) {
          const flight = await this.flights.findById(booking.flightId).session(session);
          if (!flight) throw new NotFoundException('Flight not found');
          const now = new Date();
          if (!byAirline && flight.departureAt.getTime() <= now.getTime()) {
            throw new BadRequestException('This flight has already departed, so the booking can no longer be cancelled');
          }
          if (byAirline) {
            // the airline cancelled the flight: the traveler gets everything back
            booking.refundAmount = booking.agreedPrice;
            booking.cancellationPolicySnapshot = { reason: 'FLIGHT_CANCELLED_BY_AIRLINE', evaluatedAt: now, refundPercent: 100 };
          } else {
            const airline = await this.airlines.findById(flight.airlineId).session(session);
            const policy = (airline?.cancellationPolicy ?? {}) as Record<string, unknown>;
            const refundable = policy.refundable === true;
            const tiers = Array.isArray(policy.tiers) ? (policy.tiers as CancellationTier[]) : [];
            const deadlineHours = Number(policy.deadlineHours ?? 0);
            const fee = Number(policy.fee ?? 0);
            const deadline = new Date(flight.departureAt.getTime() - deadlineHours * 3_600_000);
            let refundPercent: number;
            if (!refundable) refundPercent = 0;
            else if (tiers.length) {
              // official tiers by days before departure (7d 100%, 3d 50%, 1d 20%, else 0%)
              refundPercent = calculateRefundPercent(tiers, daysUntil(flight.departureAt, now));
            } else refundPercent = now <= deadline ? -1 : 0; // -1: price minus fee
            booking.refundAmount =
              refundPercent === -1
                ? Math.max(0, booking.agreedPrice - fee)
                : calculateRefundAmount(booking.agreedPrice, refundPercent);
            booking.cancellationPolicySnapshot = {
              ...policy,
              evaluatedAt: now,
              deadline,
              refundPercent: refundPercent === -1 ? undefined : refundPercent,
              eligibleForRefund: booking.refundAmount > 0,
            };
          }
        } else if (![FlightBookingStatus.HELD, FlightBookingStatus.PENDING_PAYMENT].includes(booking.status)) {
          throw new BadRequestException('This booking cannot be cancelled');
        }

        // FLT-27: seats reserved for an unpaid flight change go back too
        if (booking.pendingChange) {
          await this.flights.updateOne(
            { _id: booking.pendingChange.flightId, 'cabins.cabinId': booking.pendingChange.cabinId },
            { $inc: { 'cabins.$.availableSeats': booking.passengerCount } },
            { session },
          );
          booking.pendingChange = null;
        }
        const flightUpdate = await this.flights.updateOne(
          { _id: booking.flightId, 'cabins.cabinId': booking.cabinId },
          { $inc: { 'cabins.$.availableSeats': booking.passengerCount } },
          { session },
        );
        if (!flightUpdate.matchedCount) throw new NotFoundException('Flight cabin not found');
        booking.status = FlightBookingStatus.CANCELLED;
        booking.cancelledAt = new Date();
        if (!wasConfirmed) booking.refundAmount = 0;
        await booking.save({ session });
        cancellationResult.booking = booking;
      });
    } finally {
      await session.endSession();
    }
    const cancelled = cancellationResult.booking;
    if (!cancelled) {
      throw new NotFoundException('Flight booking could not be cancelled');
    }
    return cancelled;
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async expireHoldsJob() {
    await this.expireHolds();
  }

  /**
   * Expires holds whose time is up and gives their seats back. Safe to run many times in parallel:
   * each booking is claimed with a conditional update, so its seats are returned exactly once.
   * Pass a flightId to sweep only that flight (used right before a new hold).
   */
  async expireHolds(flightId?: string) {
    const now = new Date();
    const expired = await this.bookings
      .find({
        status: { $in: [FlightBookingStatus.HELD, FlightBookingStatus.PENDING_PAYMENT] },
        holdExpiresAt: { $lte: now },
        ...(flightId ? { flightId: { $in: [flightId, new Types.ObjectId(flightId)] as any[] } } : {}),
      })
      .limit(200)
      .lean();

    for (const item of expired) {
      try {
        await this.connection.transaction(async (session) => {
          const claimed = await this.bookings.findOneAndUpdate(
            { _id: item._id, status: item.status, holdExpiresAt: { $lte: now } },
            { $set: { status: FlightBookingStatus.EXPIRED } },
            { returnDocument: 'after', session },
          );
          if (!claimed) return;
          await this.flights.updateOne(
            { _id: claimed.flightId, 'cabins.cabinId': claimed.cabinId },
            { $inc: { 'cabins.$.availableSeats': claimed.passengerCount } },
            { session },
          );
        });
      } catch (error) {
        this.logger.error(`Could not expire hold ${String(item._id)}: ${String(error)}`);
      }
    }
  }
}
