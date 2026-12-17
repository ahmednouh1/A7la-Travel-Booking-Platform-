import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ClientSession, Connection, Model, Types } from 'mongoose';
import { Flight, FlightDocument } from '../../flights/schemas/flight.schema';
import {
  FlightBooking,
  FlightBookingDocument,
  FlightBookingStatus,
} from '../schemas/flight-booking.schema';
import { ChooseSeatDto } from '../dto/choose-seat.dto';
import { FlightSeat, FlightSeatDocument } from './flight-seat.schema';
import { buildSeatLayout, seatsOfCabin } from './seat-map';

const sameUser = (userId: string) => ({
  $in: [userId, new Types.ObjectId(userId)] as any[],
});
const sameId = (id: Types.ObjectId | string) => ({
  $in: [new Types.ObjectId(String(id)), String(id)] as any[],
});

type SeatStatus = 'FREE' | 'TAKEN' | 'MINE';

/**
 * FLT-28 (optional): travelers choose seats for the passengers of a confirmed booking.
 * A seat belongs to a booking only while that booking is CONFIRMED: seats of cancelled
 * or expired bookings count as free again.
 */
@Injectable()
export class FlightSeatsService {
  constructor(
    @InjectModel(FlightSeat.name)
    private readonly seats: Model<FlightSeatDocument>,
    @InjectModel(FlightBooking.name)
    private readonly bookings: Model<FlightBookingDocument>,
    @InjectModel(Flight.name) private readonly flights: Model<FlightDocument>,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  /** GET /flight-bookings/:id/seats: the seat map of my cabin. */
  async getSeatMap(bookingId: string, userId: string) {
    const { booking, flight } = await this.load(bookingId, userId);
    const layout = buildSeatLayout(flight.cabins).get(booking.cabinId) ?? [];

    const flightSeats = await this.seats
      .find({ flightId: sameId(flight._id) })
      .lean<(FlightSeat & { _id: Types.ObjectId })[]>();
    const liveBookings = await this.bookings
      .find({
        _id: { $in: flightSeats.map((s) => s.bookingId) },
        flightId: sameId(flight._id),
        status: FlightBookingStatus.CONFIRMED,
      })
      .select('_id passengers.seat')
      .lean<{ _id: Types.ObjectId; passengers: { seat?: string }[] }[]>();
    const liveById = new Map(liveBookings.map((row) => [String(row._id), row]));
    const statusOf = new Map<
      string,
      { status: SeatStatus; passengerIndex?: number }
    >();
    const seatOfPassenger = booking.passengers.map(
      (p) => (p as { seat?: string }).seat,
    );
    for (const s of flightSeats) {
      const holder = String(s.bookingId);
      if (holder === String(booking._id)) {
        // Only the seat the booking still lists counts (a re-seeded booking starts without seats)
        if (seatOfPassenger[s.passengerIndex] === s.seat) {
          statusOf.set(s.seat, {
            status: 'MINE',
            passengerIndex: s.passengerIndex,
          });
        }
      } else {
        const owner = liveById.get(holder);
        // A confirmed booking may still have an obsolete seat record after a partial
        // failure or a flight change. It owns the seat only while it lists that exact seat.
        if (owner?.passengers?.[s.passengerIndex]?.seat === s.seat) {
          statusOf.set(s.seat, { status: 'TAKEN' });
        }
      }
    }

    const blocked = this.whyLocked(booking, flight);
    return {
      bookingId: String(booking._id),
      bookingReference: booking.bookingReference,
      cabin: booking.cabin,
      flight: {
        id: String(flight._id),
        flightNumber: flight.flightNumber,
        departureAirportCode: flight.departureAirportCode,
        arrivalAirportCode: flight.arrivalAirportCode,
        departureAt: flight.departureAt,
      },
      canChoose: blocked === null,
      lockedReason: blocked,
      passengers: booking.passengers.map((p, index) => ({
        index,
        name: `${p.firstName} ${p.lastName}`,
        passengerType: p.passengerType,
        seat: (p as { seat?: string }).seat ?? null,
      })),
      rows: layout.map((row) => ({
        row: row.row,
        seats: row.seats.map((seat) => ({
          seat,
          status: 'FREE' as SeatStatus,
          ...statusOf.get(seat),
        })),
      })),
    };
  }

  /** PATCH /flight-bookings/:id/seat: choose (or change) the seat of one passenger. */
  async chooseSeat(bookingId: string, userId: string, dto: ChooseSeatDto) {
    const session = await this.connection.startSession();
    try {
      await session.withTransaction(async () => {
        const { booking, flight } = await this.load(bookingId, userId, session);
        const blocked = this.whyLocked(booking, flight);
        if (blocked) throw new BadRequestException(blocked);

        if (dto.passengerIndex >= booking.passengers.length) {
          throw new BadRequestException('This passenger is not on the booking');
        }
        if (!seatsOfCabin(flight.cabins, booking.cabinId).has(dto.seat)) {
          throw new BadRequestException(
            `Seat ${dto.seat} is not in your ${booking.cabin.replace('_', ' ').toLowerCase()} cabin`,
          );
        }
        const current = (
          booking.passengers[dto.passengerIndex] as { seat?: string }
        ).seat;
        if (current === dto.seat) return;

        // Remove an obsolete seat record only when its confirmed booking no longer
        // lists that exact seat. All of this and the passenger update are atomic.
        const existing = await this.seats
          .findOne({ flightId: sameId(flight._id), seat: dto.seat })
          .session(session)
          .lean<FlightSeat & { _id: Types.ObjectId }>();
        if (existing) {
          if (await this.isHeld(existing, session)) {
            throw new ConflictException(
              `Seat ${dto.seat} is already taken. Please choose another seat.`,
            );
          }
          await this.seats.deleteOne({ _id: existing._id }, { session });
        }

        await this.seats.create(
          [{ flightId: flight._id, seat: dto.seat, bookingId: booking._id, passengerIndex: dto.passengerIndex }],
          { session },
        );
        await this.seats.deleteMany(
          {
            bookingId: booking._id,
            passengerIndex: dto.passengerIndex,
            seat: { $ne: dto.seat },
          },
          { session },
        );
        const saved = await this.bookings.updateOne(
          {
            _id: booking._id,
            userId: sameUser(userId),
            flightId: sameId(flight._id),
            status: FlightBookingStatus.CONFIRMED,
          },
          { $set: { [`passengers.${dto.passengerIndex}.seat`]: dto.seat } },
          { session },
        );
        if (saved.matchedCount !== 1) {
          throw new ConflictException('The booking changed while choosing a seat. Refresh and try again.');
        }
      });
    } catch (err: unknown) {
      if ((err as { code?: number })?.code === 11000) {
        throw new ConflictException(
          `Seat ${dto.seat} is already taken. Please choose another seat.`,
        );
      }
      throw err;
    } finally {
      await session.endSession();
    }
    return this.getSeatMap(bookingId, userId);
  }

  /** A seat record is live when its booking is CONFIRMED and still lists that seat. */
  private async isHeld(holder: FlightSeat, session?: ClientSession) {
    const ownerQuery = this.bookings
      .findOne({
        _id: holder.bookingId,
        flightId: sameId(holder.flightId),
        status: FlightBookingStatus.CONFIRMED,
      })
      .select('passengers.seat');
    if (session) ownerQuery.session(session);
    const owner = await ownerQuery.lean<{ passengers: { seat?: string }[] }>();
    return owner?.passengers?.[holder.passengerIndex]?.seat === holder.seat;
  }

  private whyLocked(booking: FlightBooking, flight: Flight): string | null {
    if (booking.status !== FlightBookingStatus.CONFIRMED) {
      return 'Seats can be chosen once the booking is paid and confirmed';
    }
    if (flight.status === 'CANCELLED') return 'This flight was cancelled';
    if (new Date(flight.departureAt).getTime() <= Date.now())
      return 'This flight has already departed';
    return null;
  }

  private async load(bookingId: string, userId: string, session?: ClientSession) {
    if (!Types.ObjectId.isValid(bookingId))
      throw new BadRequestException('Invalid booking id');
    const bookingQuery = this.bookings.findOne({
      _id: bookingId,
      userId: sameUser(userId),
    });
    if (session) bookingQuery.session(session);
    const booking = await bookingQuery.lean<FlightBooking & { _id: Types.ObjectId }>();
    if (!booking) throw new NotFoundException('Flight booking not found');
    const flightQuery = this.flights.findOne({ _id: sameId(booking.flightId) });
    if (session) flightQuery.session(session);
    const flight = await flightQuery.lean<Flight & { _id: Types.ObjectId }>();
    if (!flight) throw new NotFoundException('Flight not found');
    return { booking, flight };
  }
}
