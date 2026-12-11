import {
  BadRequestException, ConflictException, ForbiddenException, Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Airline, AirlineDocument } from './schemas/airline.schema';
import { CabinInventory, Flight, FlightDocument } from './schemas/flight.schema';
import { Airport, AirportDocument } from './schemas/reference-data.schema';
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
  ) {}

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
    const start = new Date(departureDate), end = new Date(departureDate);
    if (Number.isNaN(start.getTime())) throw new BadRequestException('Invalid departureDate');
    end.setUTCDate(end.getUTCDate() + 1);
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
      const retStart = new Date(returnDate!); const retEnd = new Date(retStart); retEnd.setUTCDate(retEnd.getUTCDate() + 1);
      if (Number.isNaN(retStart.getTime()) || retStart < end) throw new BadRequestException('returnDate must be a valid date after departureDate');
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
  async updateFlight(id: string, dto: UpdateFlightDto, user: AuthUser) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid flight id');
    const existing = await this.flights.findById(id);
    if (!existing) throw new NotFoundException('Flight not found');
    await this.flightAccess(existing, user);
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
    return this.flights.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true });
  }
  async cancelFlight(id: string, user: AuthUser) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid flight id');
    const flight = await this.flights.findById(id);
    if (!flight) throw new NotFoundException('Flight not found');
    await this.flightAccess(flight, user);
    if (flight.status === 'CANCELLED') return flight;
    flight.status = 'CANCELLED';
    return flight.save();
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
