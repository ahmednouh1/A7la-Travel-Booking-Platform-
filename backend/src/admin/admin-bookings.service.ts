import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import {
  FlightBooking,
  FlightBookingDocument,
} from '../flight-bookings/schemas/flight-booking.schema';
import {
  HotelBooking,
  HotelBookingDocument,
} from '../hotels/schemas/hotel-booking.schema';
import {
  AdminBookingItemDto,
  PaginatedAdminBookingsDto,
} from './dto/admin-booking-response.dto';

type BookingType = 'FLIGHT' | 'HOTEL';
type SortDirection = 1 | -1;

interface BookingRecord {
  [key: string]: unknown;
  _id: Types.ObjectId | string;
  userId: Types.ObjectId | string;
  createdAt: Date | string;
}

@Injectable()
export class AdminBookingsService {
  constructor(
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel: Model<FlightBookingDocument>,

    @InjectModel(HotelBooking.name)
    private readonly hotelBookingModel: Model<HotelBookingDocument>,
  ) {}

  async listBookings(
    query: PaginationQueryDto,
  ): Promise<PaginatedAdminBookingsDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const direction = this.parseSort(query.sort);

    const skip = (page - 1) * limit;

    // Fetch enough records from each collection to calculate
    // the correct page after merging both collections.
    const fetchLimit = skip + limit;

    const sort = {
      createdAt: direction,
      _id: direction,
    };

    const [
      flightDocs,
      flightTotal,
      hotelDocs,
      hotelTotal,
    ] = await Promise.all([
      this.flightBookingModel
        .find({})
        .sort(sort)
        .limit(fetchLimit)
        .lean()
        .exec(),

      this.flightBookingModel.countDocuments({}).exec(),

      this.hotelBookingModel
        .find({})
        .sort(sort)
        .limit(fetchLimit)
        .lean()
        .exec(),

      this.hotelBookingModel.countDocuments({}).exec(),
    ]);

    const flightItems = (
      flightDocs as unknown as BookingRecord[]
    ).map((booking) => this.toItem(booking, 'FLIGHT'));

    const hotelItems = (
      hotelDocs as unknown as BookingRecord[]
    ).map((booking) => this.toItem(booking, 'HOTEL'));

    const combined = [...flightItems, ...hotelItems];

    // Apply global sorting after combining both collections.
    combined.sort((a, b) => {
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();

      if (dateA !== dateB) {
        return direction * (dateA - dateB);
      }

      const idOrder = a._id.localeCompare(b._id);
      return direction * idOrder;
    });

    const total = flightTotal + hotelTotal;

    return {
      items: combined.slice(skip, skip + limit),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  private toItem(
    booking: BookingRecord,
    bookingType: BookingType,
  ): AdminBookingItemDto {
    return {
      ...booking,
      _id: String(booking._id),
      userId: String(booking.userId),
      bookingType,
    } as AdminBookingItemDto;
  }

  private parseSort(sort?: string): SortDirection {
    if (!sort) {
      return -1;
    }

    let field = sort.trim();
    let direction: SortDirection = 1;

    if (field.startsWith('-')) {
      direction = -1;
      field = field.slice(1);
    } else if (field.includes(':')) {
      const parts = field.split(':');

      if (parts.length !== 2) {
        throw new BadRequestException('Invalid sort format');
      }

      field = parts[0];

      const value = parts[1].toLowerCase();

      if (value === 'desc') {
        direction = -1;
      } else if (value !== 'asc') {
        throw new BadRequestException(
          'Sort direction must be asc or desc',
        );
      }
    }

    if (field !== 'createdAt') {
      throw new BadRequestException(
        'Bookings can only be sorted by createdAt',
      );
    }

    return direction;
  }
}