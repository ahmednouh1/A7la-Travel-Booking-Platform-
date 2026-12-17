import {
  BadRequestException, ConflictException, ForbiddenException, Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ModuleRef } from '@nestjs/core';
import { FlightBookingsService } from '../flight-bookings/flight-bookings.service';
import { Model, Types } from 'mongoose';
import { Airline, AirlineDocument } from './schemas/airline.schema';
import { CabinInventory, Flight, FlightDocument } from './schemas/flight.schema';
import { Airport, AirportDocument } from './schemas/reference-data.schema';
import { localDayRange } from './local-day';

const utc = (d: Date) => d.toISOString().slice(0, 16).replace('T', ' ');
import { AuthUser } from '../common/auth-user.interface';
import { CreateAirlineDto, UpdateAirlineDto } from './dto/airline.dto';
import { CreateFlightDto, UpdateCabinDto, UpdateFlightDto } from './dto/flight.dto';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { Role } from '../common/role.enum';
import { FlightBooking, FlightBookingDocument, FlightBookingStatus } from '../flight-bookings/schemas/flight-booking.schema';

@Injectable()
export class FlightsService {
  constructor(
    @InjectModel(Airline.name) private readonly airlines: Model<AirlineDocument>,
    @InjectModel(Flight.name) private readonly flights: Model<FlightDocument>,
    @InjectModel(Airport.name) private readonly airports: Model<AirportDocument>,
    @InjectModel(FlightBooking.name) private readonly flightBookings: Model<FlightBookingDocument>,
    // FlightBookingsModule imports this module, so look its service up at run time (no circular import)
    private readonly moduleRef: ModuleRef,
  ) {}

  private bookingsService() {
    return this.moduleRef.get(FlightBookingsService, { strict: false });
  }

  private static label(f: { flightNumber: string; departureAirportCode: string; arrivalAirportCode: string; departureAt: Date }) {
    return `${f.flightNumber} ${f.departureAirportCode} → ${f.arrivalAirportCode} (${f.departureAt.toISOString().slice(0, 16).replace('T', ' ')} UTC)`;
  }

  private async airlineAccess(airlineId: string, user: AuthUser) {
    if (user.role === Role.ADMIN) return;
    if (user.role !== Role.AIRLINE_MOD || user.providerId !== airlineId) {
      throw new ForbiddenException('You can manage only your assigned airline');
    }
  }
  private async flightAccess(flight: FlightDocument, user: AuthUser) {
    await this.airlineAccess(flight.airlineId.toString(), user);
  }

  async createAirline(dto: CreateAirlineDto) {
    try { return await this.airlines.create(dto); }
    catch (e) {
      if ((e as { code?: number }).code === 11000) throw new ConflictException('Airline code already exists');
      throw e;
    }
  }
  async getAirline(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid airline id');
    const airline = await this.airlines.findById(id).lean();
    if (!airline) throw new NotFoundException('Airline not found');
    return airline;
  }
  async updateAirline(id: string, dto: UpdateAirlineDto, user: AuthUser) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid airline id');
    await this.airlineAccess(id, user);
    try {
      const airline = await this.airlines.findByIdAndUpdate(id, { $set: dto }, { new: true, runValidators: true });
      if (!airline) throw new NotFoundException('Airline not found');
      return airline;
    } catch (e) {
      if ((e as { code?: number }).code === 11000) throw new ConflictException('Airline code already exists');
      throw e;
    }
  }

  async listAirports(query: PaginationQueryDto & { search?: string; countryId?: string; cityId?: string }) {
    const filter: Record<string, unknown> = {};
    if (query.search) filter.$or = [
      { name: { $regex: query.search, $options: 'i' } },
      { iataCode: { $regex: query.search, $options: 'i' } },
    ];
    if (query.countryId) filter.countryId = query.countryId;
    if (query.cityId) filter.cityId = query.cityId;
    const page = query.page || 1, limit = query.limit || 10;
    const [items, total] = await Promise.all([
      this.airports.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      this.airports.countDocuments(filter),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async createFlight(dto: CreateFlightDto, user: AuthUser) {
    if (!Types.ObjectId.isValid(dto.airlineId)) throw new BadRequestException('Invalid airline id');
    await this.airlineAccess(dto.airlineId, user);
    const airline = await this.airlines.findById(dto.airlineId);
    if (!airline || !airline.isActive) throw new NotFoundException('Active airline not found');
    const departure = new Date(dto.departureAt), arrival = new Date(dto.arrivalAt);
    if (arrival <= departure) throw new BadRequestException('Arrival must be after departure');
    const [from, to] = await Promise.all([
      this.airports.findOne({ iataCode: dto.departureAirportCode.toUpperCase() }),
      this.airports.findOne({ iataCode: dto.arrivalAirportCode.toUpperCase() }),
    ]);
    if (!from || !to) throw new BadRequestException('Departure and arrival airports must exist in reference data');
    if (from.iataCode === to.iataCode) throw new BadRequestException('Departure and arrival airports must differ');
    const cabins = dto.cabins.map(c => ({
      ...c, cabinId: c.cabinId, availableSeats: c.totalSeats,
    }));
    return this.flights.create({
      ...dto, departureAirportCode: from.iataCode, arrivalAirportCode: to.iataCode,
      departureAt: departure, arrivalAt: arrival, cabins,
    });
  }

  async search(query: Record<string, string | undefined>) {
    const {
      from, to, departureDate, returnDate, tripType = 'one-way', cabin,
      adults = '1', children = '0', infants = '0', minPrice, maxPrice,
      sort = 'departureAt', order = 'asc', page = '1', limit = '10',
    } = query;
    if (!from || !to || !departureDate) throw new BadRequestException('from, to and departureDate are required');
    if (from.toUpperCase() === to.toUpperCase()) throw new BadRequestException('Origin and destination must differ');
    if (!['one-way', 'round-trip'].includes(tripType)) throw new BadRequestException('tripType must be one-way or round-trip');
    if (tripType === 'round-trip' && !returnDate) throw new BadRequestException('returnDate is required for round-trip');
    const counts = [adults, children, infants].map(Number);
    if (counts.some(n => !Number.isInteger(n) || n < 0) || counts[0] < 1) throw new BadRequestException('Passenger counts are invalid');
    const passengers = counts.reduce((a, b) => a + b, 0);
    if (!/^\d{4}-\d{2}-\d{2}/.test(departureDate) || Number.isNaN(new Date(departureDate).getTime())) {
      throw new BadRequestException('Invalid departureDate');
    }
    // the date is the local day at each airport, and flights that already left are not shown
    const [fromAirport, toAirport] = await Promise.all([
      this.airports.findOne({ iataCode: from.toUpperCase() }).select('timeZone').lean(),
      this.airports.findOne({ iataCode: to.toUpperCase() }).select('timeZone').lean(),
    ]);
    const now = new Date();
    const { start: dayStart, end } = localDayRange(departureDate, fromAirport?.timeZone);
    const start = dayStart < now ? now : dayStart;
    // airlineId may be stored as an ObjectId or as a string (schema type resolves to Mixed), so match both forms
    const activeAirlineIds = (
    await this.airlines.find({ isActive: true }).select('_id').lean()
    ).flatMap((airline) => [airline._id, String(airline._id)]);
    const filter: Record<string, unknown> = {
      departureAirportCode: from.toUpperCase(), arrivalAirportCode: to.toUpperCase(),
      departureAt: { $gte: start, $lt: end }, status: { $ne: 'CANCELLED' }, 
      airlineId: { $in: activeAirlineIds },
    };
    if (minPrice !== undefined || maxPrice !== undefined) {
      const price: Record<string, number> = {};
      if (minPrice !== undefined) price.$gte = Number(minPrice);
      if (maxPrice !== undefined) price.$lte = Number(maxPrice);
      if (Object.values(price).some(n => !Number.isFinite(n) || n < 0)) throw new BadRequestException('Invalid price range');
      filter['cabins.price'] = price;
    }
    const pageNo = Math.max(1, Number(page)), pageSize = Math.min(100, Math.max(1, Number(limit)));
    const allowedSort = ['departureAt', 'arrivalAt', 'flightNumber', 'price'];
    if (!allowedSort.includes(sort)) throw new BadRequestException('Unsupported sort field');
    const direction = order === 'desc' ? -1 : 1;
    const docs = await this.flights.find(filter).sort({ [sort]: direction }).lean();
    let filtered = docs.map(f => ({
      ...f,
      cabins: f.cabins.filter(c => (!cabin || c.cabin === cabin.toUpperCase()) && c.availableSeats >= passengers
        && (minPrice === undefined || c.price >= Number(minPrice))
        && (maxPrice === undefined || c.price <= Number(maxPrice))),
    })).filter(f => f.cabins.length > 0);
    const total = filtered.length;
    const items = filtered.slice((pageNo - 1) * pageSize, pageNo * pageSize);
    let returnFlights: any[] = [];
    if (tripType === 'round-trip') {
      if (!/^\d{4}-\d{2}-\d{2}/.test(returnDate!) || returnDate!.slice(0, 10) < departureDate.slice(0, 10)) {
        throw new BadRequestException('returnDate must be a valid date on or after departureDate');
      }
      const { start: retDayStart, end: retEnd } = localDayRange(returnDate!, toAirport?.timeZone);
      const retStart = retDayStart < now ? now : retDayStart;
      const ret = await this.flights.find({
        departureAirportCode: to.toUpperCase(), arrivalAirportCode: from.toUpperCase(),
        departureAt: { $gte: retStart, $lt: retEnd }, status: { $ne: 'CANCELLED' },
        ...(cabin ? { 'cabins.cabin': cabin.toUpperCase() } : {}),
        airlineId: { $in: activeAirlineIds },
      }).sort({ [sort]: direction }).lean();
      returnFlights = ret.map(f => ({ ...f, cabins: f.cabins.filter(c => c.availableSeats >= passengers && (!cabin || c.cabin === cabin.toUpperCase()) && (minPrice === undefined || c.price >= Number(minPrice)) && (maxPrice === undefined || c.price <= Number(maxPrice))) })).filter(f => f.cabins.length);
      if (sort === 'price') returnFlights = returnFlights.sort((a, b) => direction * (Math.min(...a.cabins.map((c: CabinInventory) => c.price)) - Math.min(...b.cabins.map((c: CabinInventory) => c.price))));
    }
    return { items, returnFlights, total, page: pageNo, limit: pageSize, pages: Math.ceil(total / pageSize), tripType };
  }

  // Airline moderator dashboard: all flights of one airline, newest departure first, paginated
  async listAirlineFlights(airlineId: string, query: Record<string, string | undefined>, user: AuthUser) {
    if (!Types.ObjectId.isValid(airlineId)) throw new BadRequestException('Invalid airline id');
    await this.airlineAccess(airlineId, user);
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
    // airlineId may be stored as an ObjectId or as a string, so match both forms
    const filter: Record<string, unknown> = { airlineId: { $in: [new Types.ObjectId(airlineId), airlineId] as any[] } };
    if (query.status) {
      if (!['SCHEDULED', 'DELAYED', 'CANCELLED'].includes(query.status)) throw new BadRequestException('Invalid status');
      filter.status = query.status;
    }
    const [items, total] = await Promise.all([
      this.flights.find(filter).sort({ departureAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      this.flights.countDocuments(filter),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async getFlight(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid flight id');
    const flight = await this.flights.findById(id).populate('airlineId', 'name code').lean();
    if (!flight) throw new NotFoundException('Flight not found');
    return flight;
  }
  /** FLT-09: refundable flag + refund tiers by days before departure (what cancellation applies). */
  async updateCancellationPolicy(id: string, body: Record<string, unknown>, user: AuthUser) {
    const refundable = body.refundable === true;
    const raw = body.tiers === undefined ? [] : body.tiers;
    if (!Array.isArray(raw) || raw.length > 5) throw new BadRequestException('tiers must be a list of at most 5 refund tiers');
    const tiers = raw.map((t: { daysBefore?: unknown; refundPercent?: unknown }) => ({
      daysBefore: Number(t?.daysBefore),
      refundPercent: Number(t?.refundPercent),
    }));
    if (tiers.some((t) => !Number.isInteger(t.daysBefore) || t.daysBefore < 0 || t.daysBefore > 365)) {
      throw new BadRequestException('Each tier needs daysBefore as whole days from 0 to 365');
    }
    if (tiers.some((t) => !Number.isFinite(t.refundPercent) || t.refundPercent < 0 || t.refundPercent > 100)) {
      throw new BadRequestException('Each tier needs refundPercent from 0 to 100');
    }
    if (new Set(tiers.map((t) => t.daysBefore)).size !== tiers.length) {
      throw new BadRequestException('Two tiers cannot have the same daysBefore');
    }
    // cancelling earlier can never give back less money
    const sorted = [...tiers].sort((a, b) => b.daysBefore - a.daysBefore);
    if (sorted.some((t, i) => i > 0 && t.refundPercent > sorted[i - 1].refundPercent)) {
      throw new BadRequestException('A later cancellation cannot get a bigger refund than an earlier one');
    }
    const policy: Record<string, unknown> = { refundable, tiers: refundable ? sorted : [] };
    if (refundable && !sorted.length) {
      // old style policy (no tiers): keep the deadline and fee
      policy.deadlineHours = Math.max(0, Number(body.deadlineHours ?? 0) || 0);
      policy.fee = Math.max(0, Number(body.fee ?? 0) || 0);
    }
    return this.updateAirline(id, { cancellationPolicy: policy } as never, user);
  }

  async updateFlight(id: string, dto: UpdateFlightDto, user: AuthUser) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid flight id');
    const existing = await this.flights.findById(id);
    if (!existing) throw new NotFoundException('Flight not found');
    await this.flightAccess(existing, user);
    const now = new Date();
    if (existing.status === 'CANCELLED') throw new BadRequestException('A cancelled flight cannot be changed');
    if (existing.departureAt.getTime() <= now.getTime()) {
      throw new BadRequestException('This flight has already departed and can no longer be changed');
    }
    const routeChanged =
      (dto.departureAirportCode && dto.departureAirportCode.toUpperCase() !== existing.departureAirportCode) ||
      (dto.arrivalAirportCode && dto.arrivalAirportCode.toUpperCase() !== existing.arrivalAirportCode);
    if (routeChanged && (await this.bookingsService().hasActiveBookings(id))) {
      throw new ConflictException(
        'Travelers have already booked this flight, so its route cannot be changed. Cancel it (they are refunded) and create a new flight instead.',
      );
    }
    const update = { ...dto } as Record<string, unknown>;
    if (dto.departureAirportCode || dto.arrivalAirportCode) {
      const [from, to] = await Promise.all([
        this.airports.findOne({ iataCode: (dto.departureAirportCode ?? existing.departureAirportCode).toUpperCase() }),
        this.airports.findOne({ iataCode: (dto.arrivalAirportCode ?? existing.arrivalAirportCode).toUpperCase() }),
      ]);
      if (!from || !to) throw new BadRequestException('Departure and arrival airports must exist in reference data');
      if (from.iataCode === to.iataCode) throw new BadRequestException('Departure and arrival airports must differ');
      update.departureAirportCode = from.iataCode;
      update.arrivalAirportCode = to.iataCode;
    }
    if (dto.departureAt) update.departureAt = new Date(dto.departureAt);
    if (dto.arrivalAt) update.arrivalAt = new Date(dto.arrivalAt);
    const departure = (update.departureAt as Date) || existing.departureAt;
    const arrival = (update.arrivalAt as Date) || existing.arrivalAt;
    if (arrival <= departure) throw new BadRequestException('Arrival must be after departure');
    if (dto.departureAt && departure.getTime() <= now.getTime()) {
      throw new BadRequestException('The new departure time must be in the future');
    }
    const updated = await this.flights.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true });
    const timesChanged =
      departure.getTime() !== existing.departureAt.getTime() || arrival.getTime() !== existing.arrivalAt.getTime();
    if (updated && timesChanged) {
      // FLT-05 schedule modification: tell everyone who booked it
      await this.bookingsService().notifyFlightPassengers(
        id,
        'FLIGHT_SCHEDULE_CHANGED',
        `Schedule change for your flight ${updated.flightNumber} (${updated.departureAirportCode} → ${updated.arrivalAirportCode}): ` +
          `it now departs ${utc(departure)} and lands ${utc(arrival)} UTC (before: departs ${utc(existing.departureAt)}, lands ${utc(existing.arrivalAt)}).`,
      );
    }
    return updated;
  }
  async cancelFlight(id: string, user: AuthUser) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid flight id');
    const flight = await this.flights.findById(id);
    if (!flight) throw new NotFoundException('Flight not found');
    await this.flightAccess(flight, user);
    if (flight.status === 'CANCELLED') return flight;
    if (flight.departureAt.getTime() <= Date.now()) {
      throw new BadRequestException('This flight has already departed and can no longer be cancelled');
    }
    flight.status = 'CANCELLED';
    const saved = await flight.save();
    // FLT-06: cancel and fully refund every booking on it, and notify the travelers
    const { bookingsCancelled } = await this.bookingsService().cancelForFlight(id, FlightsService.label(flight));
    return Object.assign(saved.toObject(), { bookingsCancelled });
  }
  async addCabin(id: string, dto: any, user: AuthUser) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid flight id');
    const flight = await this.flights.findById(id);
    if (!flight) throw new NotFoundException('Flight not found');
    await this.flightAccess(flight, user);
    if (flight.cabins.some(c => c.cabinId === dto.cabinId)) throw new ConflictException('Cabin id already exists');
    flight.cabins.push({ ...dto, availableSeats: dto.totalSeats } as never);
    return flight.save();
  }
  async updateCabin(id: string, cabinId: string, dto: UpdateCabinDto, user: AuthUser) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid flight id');
    const flight = await this.flights.findById(id);
    if (!flight) throw new NotFoundException('Flight not found');
    await this.flightAccess(flight, user);
    const cabin = flight.cabins.find(c => c.cabinId === cabinId);
    if (!cabin) throw new NotFoundException('Cabin not found');
    if (dto.totalSeats !== undefined) {
      const occupied = cabin.totalSeats - cabin.availableSeats;
      if (dto.totalSeats < occupied) throw new BadRequestException('Total seats cannot be less than already occupied seats');
      cabin.availableSeats = dto.availableSeats ?? dto.totalSeats - occupied;
      cabin.totalSeats = dto.totalSeats;
    } else if (dto.availableSeats !== undefined) {
      if (dto.availableSeats > cabin.totalSeats) throw new BadRequestException('Available seats cannot exceed total seats');
      cabin.availableSeats = dto.availableSeats;
    }
    if (dto.price !== undefined) cabin.price = dto.price;
    if (dto.cabin !== undefined) cabin.cabin = dto.cabin;
    return flight.save();
  }
  // FLT-29: bookings of one flight (only the airline's moderator or an admin)
  async bookings(id: string, user: AuthUser) {
    const flight = await this.scopedFlight(id, user);
    const bookings = await this.flightBookings
      .find({
        flightId: { $in: [flight._id, String(flight._id)] as any[] },
        status: { $in: [FlightBookingStatus.CONFIRMED, FlightBookingStatus.PENDING_PAYMENT, FlightBookingStatus.CANCELLED] },
      })
      .sort({ createdAt: -1 })
      .select('bookingReference status cabin cabinId passengerCount agreedPrice passengers.firstName passengers.lastName passengers.passengerType createdAt confirmedAt cancelledAt')
      .lean();
    const confirmed = bookings.filter((b) => b.status === FlightBookingStatus.CONFIRMED);
    return {
      flightId: id,
      flightNumber: flight.flightNumber,
      totalBookings: bookings.length,
      confirmedBookings: confirmed.length,
      confirmedPassengers: confirmed.reduce((sum, b) => sum + b.passengerCount, 0),
      bookings,
    };
  }

  // FLT-29: CSV of the passengers on CONFIRMED bookings
  async passengerExport(id: string, user: AuthUser) {
    const flight = await this.scopedFlight(id, user);
    const bookings = await this.flightBookings
      .find({ flightId: { $in: [flight._id, String(flight._id)] as any[] }, status: FlightBookingStatus.CONFIRMED })
      .sort({ bookingReference: 1 })
      .lean();
    const cell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const rows = [['bookingReference', 'passengerName', 'passengerType', 'dateOfBirth', 'passportNumber', 'cabin', 'checkedBags']];
    for (const booking of bookings) {
      for (const p of booking.passengers) {
        rows.push([
          booking.bookingReference,
          `${p.firstName} ${p.lastName}`,
          p.passengerType,
          p.dateOfBirth ? new Date(p.dateOfBirth).toISOString().slice(0, 10) : '',
          p.passportNumber,
          booking.cabin,
          String(p.baggage?.checkedBags ?? 0),
        ]);
      }
    }
    return rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
  }

  private async scopedFlight(id: string, user: AuthUser) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid flight id');
    const flight = await this.flights.findById(id);
    if (!flight) throw new NotFoundException('Flight not found');
    await this.flightAccess(flight, user);
    return flight;
  }
}
