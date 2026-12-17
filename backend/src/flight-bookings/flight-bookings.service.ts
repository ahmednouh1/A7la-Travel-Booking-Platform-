import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Connection, Model, Types } from 'mongoose';
import { randomUUID } from 'crypto';
import { AuthUser } from '../common/auth-user.interface';
import { Airline, AirlineDocument } from '../flights/schemas/airline.schema';
import { Flight, FlightDocument } from '../flights/schemas/flight.schema';
import { RefundsService } from '../payments/refunds.service';
import { BookingType } from '../payments/booking-type.enum';

// userId may be stored as an ObjectId or as a string (schema type resolves to Mixed), so match both forms
const sameUser = (userId: string) => ({ $in: [userId, new Types.ObjectId(userId)] as any[] });
// A traveler needs at least this long between landing and the next take-off (FLT overlap rule)
export const MIN_CONNECTION_MINUTES = 60;
import { CreateFlightBookingDto } from './dto/create-flight-booking.dto';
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
    Number(process.env.FLIGHT_HOLD_DURATION_MINUTES ?? 15) || 15,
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
  ) {}

  async createHold(dto: CreateFlightHoldDto, user: AuthUser) {
    if (!Types.ObjectId.isValid(dto.flightId)) {
      throw new BadRequestException('Invalid flight id');
    }
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.holdDurationMinutes * 60_000);
    const session = await this.connection.startSession();
    let result: FlightBookingDocument | null = null;

    try {
      await session.withTransaction(async () => {
          const target = await this.flights 
          .findById(dto.flightId)
          .select('airlineId departureAt arrivalAt')
          .session(session)
          .lean();

      if (!target) {
        throw new ConflictException(
          'Flight or cabin unavailable, or not enough seats',
        );
      }
      // One hold at a time per traveler: writing the user's document makes two parallel holds
      // (two tabs) conflict, so the second one is retried and then sees the first one.
      await this.connection
        .collection('users')
        .updateOne({ _id: new Types.ObjectId(user.userId) }, { $set: { lastHoldAttemptAt: now } }, { session });
      await this.assertNoOverlappingBooking(user.userId, target, now, session);

      const airline = await this.airlines
        .findById(target.airlineId)
        .select('isActive')
        .session(session)
        .lean();

      if (!airline || !airline.isActive) {
        throw new NotFoundException('Active airline not found');
      }
        const flight = await this.flights.findOneAndUpdate(
          {
            _id: dto.flightId,
            departureAt: { $gt: now },
            status: { $ne: 'CANCELLED' },
            cabins: {
              $elemMatch: {
                cabinId: dto.cabinId,
                availableSeats: { $gte: dto.passengerCount },
              },
            },
          },
          { $inc: { 'cabins.$.availableSeats': -dto.passengerCount } },
          { new: true, session },
        );
        if (!flight) {
          throw new ConflictException('Flight or cabin unavailable, or not enough seats');
        }
        const cabin = flight.cabins.find((item) => item.cabinId === dto.cabinId);
        if (!cabin) throw new NotFoundException('Cabin not found');

        const [booking] = await this.bookings.create(
          [{
            userId: new Types.ObjectId(user.userId),
            flightId: flight._id,
            cabinId: cabin.cabinId,
            cabin: cabin.cabin,
            passengerCount: dto.passengerCount,
            unitPrice: cabin.price,
            agreedPrice: cabin.price * dto.passengerCount,
            bookingReference: `A7F-${randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`,
            status: FlightBookingStatus.HELD,
            holdExpiresAt: expiresAt,
            passengers: [],
          }],
          { session },
        );
        result = booking;
      });
    } finally {
      await session.endSession();
    }
    return {
      message: 'Seats held successfully',
      hold: result,
      expiresAt,
      holdDurationMinutes: this.holdDurationMinutes,
    };
  }

  /**
   * A traveler cannot be on two flights at the same time: refuse a new hold when they already
   * have an active booking (CONFIRMED, or HELD / PENDING_PAYMENT whose hold has not expired)
   * on a flight whose departure-arrival window overlaps this one, or is less than
   * MIN_CONNECTION_MINUTES away from it. This also covers the same flight twice.
   */
  private async assertNoOverlappingBooking(
    userId: string,
    target: { _id: unknown; departureAt: Date; arrivalAt: Date },
    now: Date,
    session: import('mongoose').ClientSession,
  ) {
    const active = await this.bookings
      .find({
        userId: sameUser(userId),
        $or: [
          { status: FlightBookingStatus.CONFIRMED },
          {
            status: { $in: [FlightBookingStatus.HELD, FlightBookingStatus.PENDING_PAYMENT] },
            $or: [{ holdExpiresAt: { $gt: now } }, { holdExpiresAt: null }],
          },
        ],
      })
      .select('flightId bookingReference')
      .session(session)
      .lean();
    if (!active.length) return;

    const gapMs = MIN_CONNECTION_MINUTES * 60_000;
    const clash = await this.flights
      .findOne({
        _id: { $in: active.map((b) => b.flightId) },
        status: { $ne: 'CANCELLED' },
        departureAt: { $lt: new Date(target.arrivalAt.getTime() + gapMs) },
        arrivalAt: { $gt: new Date(target.departureAt.getTime() - gapMs) },
      })
      .select('flightNumber departureAirportCode arrivalAirportCode departureAt arrivalAt')
      .session(session)
      .lean();
    if (!clash) return;

    const booking = active.find((b) => String(b.flightId) === String(clash._id));
    const same = String(clash._id) === String(target._id);
    const overlaps = clash.departureAt < target.arrivalAt && clash.arrivalAt > target.departureAt;
    const other =
      `your booking ${booking?.bookingReference} on flight ${clash.flightNumber} ` +
      `(${clash.departureAirportCode} → ${clash.arrivalAirportCode}, departs ${clash.departureAt.toISOString().slice(0, 16).replace('T', ' ')} UTC)`;
    throw new ConflictException(
      same
        ? `You already have a booking on this flight (${booking?.bookingReference}). Add all passengers to one booking instead.`
        : overlaps
          ? `This flight overlaps with ${other}. You cannot be on two flights at the same time.`
          : `This flight is less than ${MIN_CONNECTION_MINUTES} minutes from ${other}. ` +
            'Leave at least 1 hour between landing and your next flight.',
    );
  }

  async createBooking(dto: CreateFlightBookingDto, user: AuthUser) {
    if (!Types.ObjectId.isValid(dto.holdId)) {
      throw new BadRequestException('Invalid hold id');
    }
    const booking = await this.bookings.findOneAndUpdate(
      {
        _id: dto.holdId,
        userId: sameUser(user.userId),
        status: FlightBookingStatus.HELD,
        holdExpiresAt: { $gt: new Date() },
        passengerCount: dto.passengers.length,
      },
      {
        $set: {
          passengers: dto.passengers.map((passenger) => ({
            ...passenger,
            dateOfBirth: new Date(passenger.dateOfBirth),
            baggage: {
              checkedBags: passenger.baggage?.checkedBags ?? 0,
              cabinBags: passenger.baggage?.cabinBags ?? 1,
              extraBaggageKg: passenger.baggage?.extraBaggageKg ?? 0,
            },
          })),
          status: FlightBookingStatus.PENDING_PAYMENT,
        },
      },
      { new: true, runValidators: true },
    );
    if (!booking) {
      const hold = await this.bookings.findOne({ _id: dto.holdId, userId: sameUser(user.userId) });
      if (!hold) throw new NotFoundException('Flight hold not found');
      if (hold.passengerCount !== dto.passengers.length) {
        throw new BadRequestException('Passenger details count must match the held seat count');
      }
      throw new ConflictException('This hold is no longer active or has already been used');
    }
    return {
      message: 'Passenger details saved. Booking is awaiting payment confirmation.',
      booking,
    };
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
    const booking = await this.bookings.findOne({
      _id: id,
      userId: sameUser(userId),
      status: FlightBookingStatus.CONFIRMED,
    }).populate('flightId').lean();
    if (!booking) {
      throw new NotFoundException('Confirmed flight booking not found');
    }
    return {
      ticketType: 'E-TICKET',
      bookingReference: booking.bookingReference,
      passengerNames: booking.passengers.map((p) => `${p.firstName} ${p.lastName}`),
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
      { new: true },
    );
    if (!booking) throw new ConflictException('Booking is not awaiting payment or its hold has expired');
    return booking;
  }

  async cancel(bookingId: string) {
    return this.cancelAndRefund(bookingId);
  }

  async cancelBooking(id: string, userId: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid booking id');
    const booking = await this.bookings.findOne({ _id: id, userId: sameUser(userId) });
    if (!booking) throw new NotFoundException('Flight booking not found');
    return this.cancelAndRefund(id);
  }

  private async cancelAndRefund(id: string) {
    const cancelled = await this.cancelById(id);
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

  private async cancelById(id: string) {
    const session = await this.connection.startSession();
    const cancellationResult: { booking: FlightBookingDocument | null } = { booking: null };
    try {
      await session.withTransaction(async () => {
        const booking = await this.bookings.findById(id).session(session);
        if (!booking) throw new NotFoundException('Flight booking not found');
        if ([FlightBookingStatus.CANCELLED, FlightBookingStatus.EXPIRED].includes(booking.status)) {
          cancellationResult.booking = booking;
          return;
        }
        const wasConfirmed = booking.status === FlightBookingStatus.CONFIRMED;
        if (wasConfirmed) {
          const flight = await this.flights.findById(booking.flightId).session(session);
          if (!flight) throw new NotFoundException('Flight not found');
          const airline = await this.airlines.findById(flight.airlineId).session(session);
          const policy = (airline?.cancellationPolicy ?? {}) as Record<string, unknown>;
          const refundable = policy.refundable === true;
          const deadlineHours = Number(policy.deadlineHours ?? 0);
          const fee = Number(policy.fee ?? 0);
          const deadline = new Date(flight.departureAt.getTime() - deadlineHours * 3_600_000);
          const eligibleForRefund = refundable && new Date() <= deadline;
          booking.refundAmount = eligibleForRefund
            ? Math.max(0, booking.agreedPrice - fee)
            : 0;
          booking.cancellationPolicySnapshot = {
            ...policy,
            evaluatedAt: new Date(),
            deadline,
            eligibleForRefund,
          };
        } else if (![FlightBookingStatus.HELD, FlightBookingStatus.PENDING_PAYMENT].includes(booking.status)) {
          throw new BadRequestException('This booking cannot be cancelled');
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
  async expireHolds() {
    const now = new Date();
    const expired = await this.bookings.find({
      status: { $in: [FlightBookingStatus.HELD, FlightBookingStatus.PENDING_PAYMENT] },
      holdExpiresAt: { $lte: now },
    }).limit(100).lean();

    for (const item of expired) {
      const session = await this.connection.startSession();
      try {
        await session.withTransaction(async () => {
          const claimed = await this.bookings.findOneAndUpdate(
            { _id: item._id, status: item.status, holdExpiresAt: { $lte: now } },
            { $set: { status: FlightBookingStatus.EXPIRED } },
            { new: true, session },
          );
          if (!claimed) return;
          await this.flights.updateOne(
            { _id: claimed.flightId, 'cabins.cabinId': claimed.cabinId },
            { $inc: { 'cabins.$.availableSeats': claimed.passengerCount } },
            { session },
          );
        });
      } finally {
        await session.endSession();
      }
    }
  }
}
