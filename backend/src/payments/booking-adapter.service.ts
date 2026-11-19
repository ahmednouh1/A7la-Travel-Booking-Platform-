import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  NotImplementedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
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
    private hotelsService: HotelsService,
  ) {}

  private flightsNotReady(): never {
    throw new NotImplementedException('Flight bookings are not available yet');
  }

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

  async getPayableBooking(
    type: BookingType,
    bookingId: string,
    userId: string,
  ): Promise<PayableBooking> {
    if (type === BookingType.FLIGHT) {
      return this.flightsNotReady();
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
      return this.flightsNotReady();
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

  async confirm(type: BookingType, bookingId: string): Promise<void> {
    if (type === BookingType.FLIGHT) {
      return this.flightsNotReady();
    }
    await this.hotelsService.confirm(bookingId);
  }
}