import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { FlightBookingsService } from '../flight-bookings/flight-bookings.service';
import {
  FlightBooking,
  FlightBookingDocument,
  FlightBookingStatus,
} from '../flight-bookings/schemas/flight-booking.schema';
import { Airline, AirlineDocument } from '../flights/schemas/airline.schema';
import { Flight, FlightDocument } from '../flights/schemas/flight.schema';
import { HotelsService } from '../hotels/hotels.service';
import {
  HotelBooking,
  HotelBookingDocument,
  HotelBookingStatus,
} from '../hotels/schemas/hotel-booking.schema';
import { BookingType } from './booking-type.enum';

export interface PayableBooking {
  bookingType: BookingType;
  bookingId: string;
  ownerId: string;
  totalPrice: number;
  holdExpiresAt: Date;
}

export interface BookingPolicies {
  bookingType: BookingType;
  bookingId: string;
  policies: Record<string, unknown>;
}

@Injectable()
export class BookingAdapterService {
  constructor(
    @InjectModel(HotelBooking.name)
    private hotelBookingModel: Model<HotelBookingDocument>,
    @InjectModel(FlightBooking.name)
    private flightBookingModel: Model<FlightBookingDocument>,
    @InjectModel(Flight.name)
    private flightModel: Model<FlightDocument>,
    @InjectModel(Airline.name)
    private airlineModel: Model<AirlineDocument>,
    private hotelsService: HotelsService,
    private flightBookingsService: FlightBookingsService,
  ) {}

  private async findHotelBooking(bookingId: string, userId: string) {
    if (!isValidObjectId(bookingId)) {
      throw new BadRequestException('Invalid booking id');
    }
    const booking = await this.hotelBookingModel.findById(bookingId).exec();
    if (!booking || booking.userId.toString() !== userId) {
      throw new NotFoundException('Booking not found');
    }
    return booking;
  }

  private async findFlightBooking(bookingId: string, userId: string) {
    if (!isValidObjectId(bookingId)) {
      throw new BadRequestException('Invalid booking id');
    }
    const booking = await this.flightBookingModel.findById(bookingId).exec();
    if (!booking || booking.userId.toString() !== userId) {
      throw new NotFoundException('Booking not found');
    }
    return booking;
  }

  async getPayableBooking(
    type: BookingType,
    bookingId: string,
    userId: string,
  ): Promise<PayableBooking> {
    if (type === BookingType.FLIGHT) {
      const booking = await this.findFlightBooking(bookingId, userId);
      if (booking.status !== FlightBookingStatus.PENDING_PAYMENT) {
        throw new ConflictException('This booking is not waiting for payment');
      }
      if (!booking.holdExpiresAt || booking.holdExpiresAt.getTime() <= Date.now()) {
        throw new ConflictException('The payment hold has expired');
      }
      return {
        bookingType: type,
        bookingId,
        ownerId: booking.userId.toString(),
        totalPrice: booking.agreedPrice,
        holdExpiresAt: booking.holdExpiresAt,
      };
    }

    const booking = await this.findHotelBooking(bookingId, userId);
    if (booking.bookingStatus !== HotelBookingStatus.PENDING_PAYMENT) {
      throw new ConflictException('This booking is not waiting for payment');
    }
    if (!booking.holdExpiresAt || booking.holdExpiresAt.getTime() <= Date.now()) {
      throw new ConflictException('The payment hold has expired');
    }
    return {
      bookingType: type,
      bookingId,
      ownerId: booking.userId.toString(),
      totalPrice: booking.totalPrice,
      holdExpiresAt: booking.holdExpiresAt,
    };
  }

  async getPolicies(
    type: BookingType,
    bookingId: string,
    userId: string,
  ): Promise<BookingPolicies> {
    if (type === BookingType.FLIGHT) {
      const booking = await this.findFlightBooking(bookingId, userId);
      const flight = await this.flightModel.findById(booking.flightId).exec();
      if (!flight) {
        throw new NotFoundException('Flight not found');
      }
      const airline = await this.airlineModel.findById(flight.airlineId).exec();
      return {
        bookingType: type,
        bookingId,
        policies: {
          departureAt: flight.departureAt,
          baggagePolicy: airline?.baggagePolicy ?? {},
          cancellationPolicy: airline?.cancellationPolicy ?? {},
        },
      };
    }

    const booking = await this.findHotelBooking(bookingId, userId);
    const hotelPolicy = await this.hotelsService.getHotelPolicy(
      booking.hotelId.toString(),
    );
    return {
      bookingType: type,
      bookingId,
      policies: {
        checkIn: booking.checkIn,
        checkOut: booking.checkOut,
        hotelPolicy,
      },
    };
  }

  async isHoldOver(type: BookingType, bookingId: string): Promise<boolean> {
    if (!isValidObjectId(bookingId)) {
      return false;
    }
    if (type === BookingType.FLIGHT) {
      const booking = await this.flightBookingModel.findById(bookingId).exec();
      if (!booking || booking.status !== FlightBookingStatus.PENDING_PAYMENT) {
        return true;
      }
      return (
        !booking.holdExpiresAt || booking.holdExpiresAt.getTime() <= Date.now()
      );
    }
    const booking = await this.hotelBookingModel.findById(bookingId).exec();
    if (!booking || booking.bookingStatus !== HotelBookingStatus.PENDING_PAYMENT) {
      return true;
    }
    return (
      !booking.holdExpiresAt || booking.holdExpiresAt.getTime() <= Date.now()
    );
  }

  async confirm(type: BookingType, bookingId: string): Promise<void> {
    if (type === BookingType.FLIGHT) {
      await this.flightBookingsService.confirm(bookingId);
      return;
    }
    await this.hotelsService.confirm(bookingId);
  }
}