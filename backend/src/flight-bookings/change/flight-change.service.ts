import {
  BadRequestException,
  ConflictException,
  forwardRef,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Connection, Model, Types } from 'mongoose';
import { randomUUID } from 'crypto';
import { Airline, AirlineDocument } from '../../flights/schemas/airline.schema';
import { Flight, FlightDocument } from '../../flights/schemas/flight.schema';
import { NotificationsService } from '../../notifications/notifications.service';
import { BookingType } from '../../payments/booking-type.enum';
import { RefundsService } from '../../payments/refunds.service';
import { FlightBookingsService } from '../flight-bookings.service';
import {
  FlightBooking,
  FlightBookingDocument,
  FlightBookingStatus,
  PendingFlightChange,
} from '../schemas/flight-booking.schema';

const sameUser = (userId: string) => ({
  $in: [userId, new Types.ObjectId(userId)] as any[],
});
const sameId = (id: unknown) => ({
  $in: [new Types.ObjectId(String(id)), String(id)] as any[],
});
const money = (n: number) => Math.round(n * 100) / 100;

type LeanFlight = Flight & { _id: Types.ObjectId };

/**
 * FLT-27 (optional): a traveler changes a CONFIRMED booking to another flight of the same airline,
 * on the same route and in the same cabin class, before departure.
 * - Cheaper or same price: the booking moves at once and the difference is refunded on Stripe.
 * - More expensive: the new seats are reserved for the hold period while the traveler pays the
 *   difference (POST /payments/flight-change); the Stripe webhook then completes the change.
 * Chosen seats (FLT-28) are cleared, because they belonged to the old flight.
 */
@Injectable()
export class FlightChangeService {
  private readonly logger = new Logger(FlightChangeService.name);
  private readonly holdMinutes = Math.max(
    1,
    Number(process.env.FLIGHT_HOLD_DURATION_MINUTES ?? 10) || 10,
  );

  constructor(
    @InjectModel(FlightBooking.name)
    private readonly bookings: Model<FlightBookingDocument>,
    @InjectModel(Flight.name) private readonly flights: Model<FlightDocument>,
    @InjectModel(Airline.name)
    private readonly airlines: Model<AirlineDocument>,
    @InjectConnection() private readonly connection: Connection,
    private readonly flightBookings: FlightBookingsService,
    @Inject(forwardRef(() => RefundsService))
    private readonly refunds: RefundsService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  /** GET /flight-bookings/:id/change-options: flights I can change to, with the price difference. */
  async getOptions(bookingId: string, userId: string) {
    const { booking, flight } = await this.loadChangeable(bookingId, userId);
    const candidates = await this.flights
      .find(this.candidateFilter(booking, flight))
      .sort({ departureAt: 1 })
      .limit(50)
      .lean<LeanFlight[]>();
    return {
      bookingId: String(booking._id),
      bookingReference: booking.bookingReference,
      cabin: booking.cabin,
      passengerCount: booking.passengerCount,
      currentTotal: booking.agreedPrice,
      currentFlight: this.flightSummary(flight),
      pendingChange: this.pendingSummary(booking.pendingChange),
      options: candidates.map((f) => {
        const cabin = f.cabins.find((c) => c.cabin === booking.cabin)!;
        // extra-bag fees chosen at booking time stay on the ticket when the flight changes
        const newTotal = money(cabin.price * booking.passengerCount + (booking.baggageFee ?? 0));
        return {
          ...this.flightSummary(f),
          cabinId: cabin.cabinId,
          unitPrice: cabin.price,
          availableSeats: cabin.availableSeats,
          newTotal,
          priceDifference: money(newTotal - booking.agreedPrice),
        };
      }),
    };
  }

  /** PATCH /flight-bookings/:id/change-flight */
  async requestChange(bookingId: string, userId: string, newFlightId: string) {
    if (!Types.ObjectId.isValid(newFlightId))
      throw new BadRequestException('Invalid flight id');
    const { booking, flight } = await this.loadChangeable(bookingId, userId);
    if (String(flight._id) === newFlightId)
      throw new BadRequestException('The booking is already on this flight');

    // A new request replaces an unpaid one
    if (booking.pendingChange)
      await this.releasePending(
        booking._id,
        booking.pendingChange,
        booking.passengerCount,
      );

    const target = await this.flights
      .findOne({ ...this.candidateFilter(booking, flight), _id: newFlightId })
      .lean<LeanFlight>();
    if (!target) {
      throw new BadRequestException(
        'You can change only to a later-scheduled flight of the same airline, on the same route, with free seats in your cabin class',
      );
    }
    const now = new Date();
    // FLT overlap rule: the same passports must not be on another flight at that time
    await this.flightBookings.assertPassengersFree(
      booking.passengers.map((p) => p.passportNumber),
      target,
      booking._id,
      now,
    );

    // Reserve the seats on the new flight (atomic: never more than the free seats)
    const reserved = await this.flights.findOneAndUpdate(
      {
        _id: target._id,
        status: { $ne: 'CANCELLED' },
        departureAt: { $gt: now },
        cabins: {
          $elemMatch: {
            cabin: booking.cabin,
            availableSeats: { $gte: booking.passengerCount },
          },
        },
      },
      { $inc: { 'cabins.$.availableSeats': -booking.passengerCount } },
      { new: true },
    );
    if (!reserved)
      throw new ConflictException(
        'There are no longer enough free seats on that flight',
      );
    const cabin = reserved.cabins.find((c) => c.cabin === booking.cabin)!;
    const newAgreedPrice = money(cabin.price * booking.passengerCount + (booking.baggageFee ?? 0));
    const pending: PendingFlightChange = {
      changeId: randomUUID(),
      flightId: reserved._id,
      cabinId: cabin.cabinId,
      cabin: cabin.cabin,
      unitPrice: cabin.price,
      newAgreedPrice,
      priceDifference: money(newAgreedPrice - booking.agreedPrice),
      expiresAt: new Date(now.getTime() + this.holdMinutes * 60_000),
    };

    if (pending.priceDifference <= 0) {
      const changed = await this.finalize(
        booking._id,
        flight._id,
        pending,
        booking.passengerCount,
      );
      let refund: unknown = null;
      if (pending.priceDifference < 0) {
        refund = await this.refunds
          .issueForBooking(
            BookingType.FLIGHT,
            String(booking._id),
            -pending.priceDifference,
            {
              reason: `FLIGHT_CHANGE:${pending.changeId}`,
            },
          )
          .catch((error: unknown) => {
            this.logger.error(
              `Change ${pending.changeId}: refund failed: ${String(error)}`,
            );
            return { status: 'FAILED', amount: -pending.priceDifference };
          });
      }
      return {
        status: 'CHANGED',
        message:
          pending.priceDifference < 0
            ? `Your booking moved to flight ${target.flightNumber}. The difference of ${(-pending.priceDifference).toFixed(2)} EGP is refunded.`
            : `Your booking moved to flight ${target.flightNumber}.`,
        priceDifference: pending.priceDifference,
        refund,
        booking: changed,
      };
    }

    // More expensive: keep the reservation until the difference is paid
    const saved = await this.bookings.updateOne(
      {
        _id: booking._id,
        status: FlightBookingStatus.CONFIRMED,
        pendingChange: null,
      },
      { $set: { pendingChange: pending } },
    );
    if (!saved.modifiedCount) {
      await this.returnSeats(
        pending.flightId,
        pending.cabinId,
        booking.passengerCount,
      );
      throw new ConflictException(
        'The booking changed meanwhile, please try again',
      );
    }
    return {
      status: 'PAYMENT_REQUIRED',
      message: `Pay the difference of ${pending.priceDifference.toFixed(2)} EGP within ${this.holdMinutes} minutes to complete the change.`,
      amountDue: pending.priceDifference,
      changeId: pending.changeId,
      expiresAt: pending.expiresAt,
    };
  }

  /** DELETE /flight-bookings/:id/change-flight: give up an unpaid change. */
  async cancelPending(bookingId: string, userId: string) {
    const booking = await this.findOwned(bookingId, userId);
    if (!booking.pendingChange)
      throw new NotFoundException(
        'There is no flight change waiting for payment',
      );
    await this.releasePending(
      booking._id,
      booking.pendingChange,
      booking.passengerCount,
    );
    return {
      message:
        'The flight change was cancelled. Your booking stays on the original flight.',
    };
  }

  /** Used by POST /payments/flight-change: what is still to pay. */
  async getPayableChange(bookingId: string, userId: string) {
    const booking = await this.findOwned(bookingId, userId);
    const pending = booking.pendingChange;
    if (booking.status !== FlightBookingStatus.CONFIRMED || !pending) {
      throw new ConflictException(
        'There is no flight change waiting for payment',
      );
    }
    if (new Date(pending.expiresAt).getTime() <= Date.now()) {
      throw new ConflictException(
        'The time to pay for this flight change has expired. Please choose the flight again.',
      );
    }
    return {
      amount: pending.priceDifference,
      changeId: pending.changeId,
      expiresAt: pending.expiresAt,
    };
  }

  /** Payment-expiry job: is this change no longer waiting for payment? */
  async isChangeOver(bookingId: string, changeId?: string) {
    if (!Types.ObjectId.isValid(bookingId)) return true;
    const booking = await this.bookings
      .findById(bookingId)
      .select('pendingChange')
      .lean();
    const pending = booking?.pendingChange;
    return (
      !pending ||
      pending.changeId !== changeId ||
      new Date(pending.expiresAt).getTime() <= Date.now()
    );
  }

  /** Stripe webhook: the difference was paid, complete the change. Throws if it can no longer be applied. */
  async applyPaidChange(bookingId: string, changeId: string) {
    const booking = await this.bookings.findById(bookingId).lean();
    const pending = booking?.pendingChange;
    if (!booking || !pending || pending.changeId !== changeId) {
      throw new ConflictException('This flight change is no longer pending');
    }
    // Paid in time (the reservation may have just passed its expiry while Stripe confirmed): still apply it
    const changed = await this.finalize(
      booking._id,
      booking.flightId,
      pending,
      booking.passengerCount,
    );
    return changed;
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async expirePendingChanges() {
    const expired = await this.bookings
      .find({ 'pendingChange.expiresAt': { $lte: new Date() } })
      .select('pendingChange passengerCount')
      .limit(100)
      .lean();
    for (const b of expired) {
      if (!b.pendingChange) continue;
      // Not yet expired when a payment for it may be finishing: the payment-expiry job cancels the intent first
      await this.releasePending(b._id, b.pendingChange, b.passengerCount).catch(
        (error: unknown) =>
          this.logger.error(
            `Could not release change of booking ${String(b._id)}: ${String(error)}`,
          ),
      );
    }
  }

  /** Cancelling a booking also gives back seats reserved for an unpaid change. */
  async releaseForBooking(bookingId: string) {
    const booking = await this.bookings
      .findById(bookingId)
      .select('pendingChange passengerCount')
      .lean();
    if (booking?.pendingChange)
      await this.releasePending(
        booking._id,
        booking.pendingChange,
        booking.passengerCount,
      );
  }

  // ---------------------------------------------------------------- helpers

  /** Moves the booking to the new flight and gives the old seats back, in one transaction. */
  private async finalize(
    bookingId: Types.ObjectId,
    oldFlightId: Types.ObjectId,
    pending: PendingFlightChange,
    passengerCount: number,
  ) {
    const session = await this.connection.startSession();
    let changed: FlightBookingDocument | null = null;
    try {
      await session.withTransaction(async () => {
        const old = await this.bookings
          .findOne({ _id: bookingId, status: FlightBookingStatus.CONFIRMED })
          .session(session);
        if (!old || String(old.flightId) !== String(oldFlightId)) {
          throw new ConflictException(
            'The booking changed meanwhile, please try again',
          );
        }
        const oldCabinId = old.cabinId;
        changed = await this.bookings.findOneAndUpdate(
          {
            _id: bookingId,
            status: FlightBookingStatus.CONFIRMED,
            flightId: old.flightId,
          },
          {
            $set: {
              flightId: pending.flightId,
              cabinId: pending.cabinId,
              cabin: pending.cabin,
              unitPrice: pending.unitPrice,
              agreedPrice: pending.newAgreedPrice,
              pendingChange: null,
            },
            $unset: { 'passengers.$[].seat': 1 },
            $push: {
              changeHistory: {
                changeId: pending.changeId,
                fromFlightId: old.flightId,
                toFlightId: pending.flightId,
                priceDifference: pending.priceDifference,
                changedAt: new Date(),
              },
            },
          },
          { new: true, session },
        );
        await this.flights.updateOne(
          { _id: old.flightId, 'cabins.cabinId': oldCabinId },
          { $inc: { 'cabins.$.availableSeats': passengerCount } },
          { session },
        );
      });
    } catch (error) {
      // The booking was not moved: give back the seats reserved on the new flight
      await this.returnSeats(pending.flightId, pending.cabinId, passengerCount);
      await this.bookings.updateOne(
        { _id: bookingId, 'pendingChange.changeId': pending.changeId },
        { $set: { pendingChange: null } },
      );
      throw error;
    } finally {
      await session.endSession();
    }
    const result = changed as FlightBookingDocument | null;
    if (result) {
      const newFlight = await this.flights
        .findById(pending.flightId)
        .select('flightNumber departureAt')
        .lean();
      await this.notifications
        ?.create(
          String(result.userId),
          'FLIGHT_CHANGED',
          `Your booking ${result.bookingReference} now flies on ${newFlight?.flightNumber ?? 'the new flight'} (${newFlight?.departureAt.toISOString().slice(0, 16).replace('T', ' ')} UTC). Please choose your seats again.`,
        )
        .catch(() => undefined);
    }
    return result;
  }

  /** Gives back the seats of an unpaid change, only once (the pendingChange is cleared atomically first). */
  private async releasePending(
    bookingId: Types.ObjectId,
    pending: PendingFlightChange,
    passengerCount: number,
  ) {
    const cleared = await this.bookings.updateOne(
      { _id: bookingId, 'pendingChange.changeId': pending.changeId },
      { $set: { pendingChange: null } },
    );
    if (cleared.modifiedCount)
      await this.returnSeats(pending.flightId, pending.cabinId, passengerCount);
  }

  private returnSeats(
    flightId: Types.ObjectId,
    cabinId: string,
    count: number,
  ) {
    return this.flights.updateOne(
      { _id: flightId, 'cabins.cabinId': cabinId },
      { $inc: { 'cabins.$.availableSeats': count } },
    );
  }

  /** Same airline, same route, same cabin class with enough free seats, later than now, not this flight. */
  private candidateFilter(booking: FlightBooking, flight: LeanFlight) {
    return {
      _id: { $ne: flight._id },
      airlineId: sameId(flight.airlineId), // stored as ObjectId or string
      departureAirportCode: flight.departureAirportCode,
      arrivalAirportCode: flight.arrivalAirportCode,
      status: { $ne: 'CANCELLED' },
      departureAt: { $gt: new Date() },
      cabins: {
        $elemMatch: {
          cabin: booking.cabin,
          availableSeats: { $gte: booking.passengerCount },
        },
      },
    };
  }

  private async findOwned(bookingId: string, userId: string) {
    if (!Types.ObjectId.isValid(bookingId))
      throw new BadRequestException('Invalid booking id');
    const booking = await this.bookings
      .findOne({ _id: bookingId, userId: sameUser(userId) })
      .lean<FlightBooking & { _id: Types.ObjectId }>();
    if (!booking) throw new NotFoundException('Flight booking not found');
    return booking;
  }

  private async loadChangeable(bookingId: string, userId: string) {
    const booking = await this.findOwned(bookingId, userId);
    if (booking.status !== FlightBookingStatus.CONFIRMED) {
      throw new BadRequestException(
        'Only a paid, confirmed booking can be changed',
      );
    }
    const flight = await this.flights
      .findOne({ _id: sameId(booking.flightId) })
      .lean<LeanFlight>();
    if (!flight) throw new NotFoundException('Flight not found');
    if (flight.status === 'CANCELLED')
      throw new BadRequestException('This flight was cancelled by the airline');
    if (new Date(flight.departureAt).getTime() <= Date.now()) {
      throw new BadRequestException(
        'This flight has already departed, so the booking can no longer be changed',
      );
    }
    const airline = await this.airlines
      .findById(flight.airlineId)
      .select('isActive')
      .lean();
    if (!airline?.isActive)
      throw new BadRequestException(
        'This airline is not taking changes right now',
      );
    return { booking, flight };
  }

  private flightSummary(f: LeanFlight) {
    return {
      flightId: String(f._id),
      flightNumber: f.flightNumber,
      departureAirportCode: f.departureAirportCode,
      arrivalAirportCode: f.arrivalAirportCode,
      departureAt: f.departureAt,
      arrivalAt: f.arrivalAt,
      status: f.status,
    };
  }

  private pendingSummary(p?: PendingFlightChange | null) {
    if (!p || new Date(p.expiresAt).getTime() <= Date.now()) return null;
    return {
      changeId: p.changeId,
      flightId: String(p.flightId),
      amountDue: p.priceDifference,
      expiresAt: p.expiresAt,
    };
  }
}
