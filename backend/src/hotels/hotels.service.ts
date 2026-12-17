
import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';

import { InjectModel, InjectConnection } from '@nestjs/mongoose';
import { ModuleRef } from '@nestjs/core';
import { Connection, Model, Types } from 'mongoose';

import { Hotel, HotelDocument, HotelStatus } from './schemas/hotel.schema';
import { Room, RoomDocument, RoomStatus } from './schemas/room.schema';

import {
  RoomNight,
  RoomNightDocument,
  RoomNightStatus,
} from './schemas/room-night.schema';

import {
  HotelPolicy,
  HotelPolicyDocument,
} from './schemas/hotel-policy.schema';

import {
  HotelBooking,
  HotelBookingDocument,
  HotelBookingStatus,
  HotelPaymentStatus,
} from './schemas/hotel-booking.schema';

import { SearchAvailableRoomsDto } from './dto/search-available-rooms.dto';
import { CreateHotelDto } from './dto/create-hotel.dto';
import { UpdateHotelDto } from './dto/update-hotel.dto';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { ManageAvailabilityDto } from './dto/manage-availability.dto';
import { UpdateHotelPolicyDto } from './dto/update-hotel-policy.dto';
import { SearchHotelsDto } from './dto/search-hotels.dto';
import { CreateHotelBookingDto } from './dto/create-hotel-booking.dto';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RefundsService } from '../payments/refunds.service';
import { BookingType } from '../payments/booking-type.enum';
import { hotelRefund } from './hotel-refund';

@Injectable()
export class HotelsService {
  constructor(
    @InjectModel(Hotel.name)
    private readonly hotelModel: Model<HotelDocument>,

    @InjectModel(Room.name)
    private readonly roomModel: Model<RoomDocument>,

    @InjectModel(RoomNight.name)
    private readonly roomNightModel: Model<RoomNightDocument>,

    @InjectModel(HotelPolicy.name)
    private readonly hotelPolicyModel: Model<HotelPolicyDocument>,

    @InjectModel(HotelBooking.name)
    private readonly hotelBookingModel: Model<HotelBookingDocument>,

    @InjectConnection()
    private readonly connection: Connection,

    // RefundsService lives in PaymentsModule, which already imports this module:
    // look it up when needed instead of importing PaymentsModule (no circular import)
    private readonly moduleRef: ModuleRef,
  ) {}

  async create(dto: CreateHotelDto, ownerId: string) {
    return this.hotelModel.create({ ...dto, ownerId });
  }

  async findAll() {
    return this.hotelModel.find().exec();
  }

  async findById(id: string) {
    const hotel = await this.hotelModel.findById(id).exec();

    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    return hotel;
  }

  async updateHotel(id: string, dto: UpdateHotelDto) {
    const hotel = await this.hotelModel.findByIdAndUpdate(
      id,
      { $set: dto },
      { returnDocument: 'after', runValidators: true },
    ).exec();

    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    return hotel;
  }

  async addRoom(hotelId: string, createRoomDto: CreateRoomDto) {
    const hotel = await this.hotelModel.findById(hotelId).exec();

    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    return this.roomModel.create({
      ...createRoomDto,
      hotelId: hotel._id,
    });
  }

  async updateRoom(
    hotelId: string,
    roomId: string,
    updateRoomDto: UpdateRoomDto,
  ) {
    const hotel = await this.hotelModel.findById(hotelId).exec();

    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    const room = await this.roomModel.findOneAndUpdate(
      { _id: roomId, hotelId: hotel._id },
      { $set: updateRoomDto },
      { returnDocument: 'after', runValidators: true },
    ).exec();

    if (!room) {
      throw new NotFoundException('Room not found in this hotel');
    }

    return room;
  }

  async deleteRoom(hotelId: string, roomId: string) {
    const hotel = await this.hotelModel.findById(hotelId).exec();

    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    const bookingReference = await this.hotelBookingModel
      .findOne({ 'rooms.roomId': roomId })
      .select('_id')
      .exec();

    if (bookingReference) {
      throw new ConflictException(
        'Cannot delete a room referenced by a hotel booking',
      );
    }

    const room = await this.roomModel.findOneAndDelete({
      _id: roomId,
      hotelId: hotel._id,
    }).exec();

    if (!room) {
      throw new NotFoundException('Room not found in this hotel');
    }

    return {
      message: 'Room deleted successfully',
      deletedRoom: room,
    };
  }

  async manageAvailability(
    hotelId: string,
    roomId: string,
    dto: ManageAvailabilityDto,
  ) {
    const hotel = await this.hotelModel.findById(hotelId).exec();

    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    const room = await this.roomModel.findOne({
      _id: roomId,
      hotelId: hotel._id,
    }).exec();

    if (!room) {
      throw new NotFoundException('Room not found in this hotel');
    }

    if (dto.status === RoomNightStatus.BOOKED) {
      throw new BadRequestException(
        'Room availability cannot be manually set to BOOKED',
      );
    }

    const uniqueDates = [...new Set(dto.dates)];
    const results = [];

    for (const dateString of uniqueDates) {
      const date = new Date(
        `${dateString.slice(0, 10)}T00:00:00.000Z`,
      );

      const existingNight = await this.roomNightModel.findOne({
        roomId: room._id,
        date,
      }).exec();

      if (existingNight?.status === RoomNightStatus.BOOKED) {
        throw new ConflictException(
          `The room is already booked on ${dateString}`,
        );
      }

      const update: Record<string, any> = {
        status: dto.status,
      };

      if (dto.pricePerNight !== undefined) {
        update.pricePerNight = dto.pricePerNight;
      }

      const night = await this.roomNightModel.findOneAndUpdate(
        { roomId: room._id, date },
        {
          $set: update,
          $setOnInsert: { roomId: room._id, date },
        },
        {
          returnDocument: 'after',
          upsert: true,
          runValidators: true,
        },
      ).exec();

      results.push(night);
    }

    return {
      message: 'Room availability updated successfully',
      updatedNights: results,
    };
  }

  async getHotelRooms(hotelId: string) {
    const hotel = await this.hotelModel.findById(hotelId).exec();

    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    const rooms = await this.roomModel
      .find({ hotelId: hotel._id })
      .sort({ roomNumber: 1 })
      .exec();

    return { hotelId: hotel._id, totalRooms: rooms.length, rooms };
  }

  async getHotelAvailability(hotelId: string) {
    const hotel = await this.hotelModel.findById(hotelId).exec();

    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    const rooms = await this.roomModel
      .find({ hotelId: hotel._id })
      .exec();

    const roomIds = rooms.map((room) => room._id);

    const availability = await this.roomNightModel
      .find({ roomId: { $in: roomIds } })
      .sort({ date: 1 })
      .exec();

    return {
      hotelId: hotel._id,
      totalRooms: rooms.length,
      availability,
    };
  }

  async updateHotelPolicy(
    hotelId: string,
    dto: UpdateHotelPolicyDto,
  ) {
    const hotel = await this.hotelModel.findById(hotelId).exec();

    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    const policy = await this.hotelPolicyModel.findOneAndUpdate(
      { hotelId: hotel._id },
      {
        $set: dto,
        $setOnInsert: { hotelId: hotel._id },
      },
      {
        returnDocument: 'after',
        upsert: true,
        runValidators: true,
      },
    ).exec();

    return {
      message: 'Hotel policy saved successfully',
      policy,
    };
  }

  async getHotelPolicy(hotelId: string) {
    const hotel = await this.hotelModel.findById(hotelId).exec();

    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    const policy = await this.hotelPolicyModel
      .findOne({ hotelId: hotel._id })
      .exec();

    if (!policy) {
      throw new NotFoundException(
        'No policy has been created for this hotel yet',
      );
    }

    return policy;
  }

  async search(query: SearchHotelsDto) {
    const checkIn = new Date(
      `${query.checkIn.slice(0, 10)}T00:00:00.000Z`,
    );

    const checkOut = new Date(
      `${query.checkOut.slice(0, 10)}T00:00:00.000Z`,
    );

    if (
      Number.isNaN(checkIn.getTime()) ||
      Number.isNaN(checkOut.getTime()) ||
      checkOut <= checkIn
    ) {
      throw new BadRequestException(
        'Check-out date must be after check-in date',
      );
    }

    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw new BadRequestException(
        'Minimum price cannot be greater than maximum price',
      );
    }

    const requiredDates: Date[] = [];

    for (
      const date = new Date(checkIn);
      date < checkOut;
      date.setUTCDate(date.getUTCDate() + 1)
    ) {
      requiredDates.push(new Date(date));
    }

    const hotels = await this.hotelModel.find({
      city: { $regex: query.destination, $options: 'i' },
      status: HotelStatus.ACTIVE,
    }).exec();

    const results = [];

    // Load all rooms and room nights in two queries instead of one query per
    // room (that made search take ~7 seconds against Atlas). Ids are matched
    // in both string and ObjectId form because older records use either.
    const bothForms = (ids: Types.ObjectId[]) =>
      ids.flatMap((id) => [id, String(id)]);

    const allRooms = hotels.length
      ? await this.roomModel
          .find({
            hotelId: { $in: bothForms(hotels.map((hotel) => hotel._id)) },
            status: RoomStatus.ACTIVE,
            capacity: { $gte: query.guests },
          })
          .exec()
      : [];

    const allNights = allRooms.length
      ? await this.roomNightModel
          .find({
            roomId: { $in: bothForms(allRooms.map((room) => room._id)) },
            date: { $gte: checkIn, $lt: checkOut },
          })
          .sort({ date: 1 })
          .exec()
      : [];

    const roomsByHotel = new Map<string, RoomDocument[]>();
    for (const room of allRooms) {
      const key = String(room.hotelId);
      roomsByHotel.set(key, [...(roomsByHotel.get(key) ?? []), room]);
    }

    const nightsByRoom = new Map<string, typeof allNights>();
    for (const night of allNights) {
      const key = String(night.roomId);
      nightsByRoom.set(key, [...(nightsByRoom.get(key) ?? []), night]);
    }

    for (const hotel of hotels) {
      const rooms = roomsByHotel.get(String(hotel._id)) ?? [];

      const availableRooms = [];

      for (const room of rooms) {
        const roomNights = nightsByRoom.get(String(room._id)) ?? [];

        if (
          roomNights.length !== requiredDates.length ||
          roomNights.some(
            (night, index) =>
              night.status !== RoomNightStatus.AVAILABLE ||
              night.date.getTime() !== requiredDates[index].getTime(),
          )
        ) {
          continue;
        }

        const nightlyPrices = roomNights.map(
          (night) => night.pricePerNight ?? room.pricePerNight,
        );

        const highestNightlyPrice = Math.max(...nightlyPrices);
        const lowestNightlyPrice = Math.min(...nightlyPrices);

        if (
          query.minPrice !== undefined &&
          highestNightlyPrice < query.minPrice
        ) {
          continue;
        }

        if (
          query.maxPrice !== undefined &&
          lowestNightlyPrice > query.maxPrice
        ) {
          continue;
        }

        const roomAmenities = room.amenities.map((item) =>
          item.toLowerCase(),
        );

        const hasRequestedAmenities = (query.amenities ?? []).every(
          (amenity) => roomAmenities.includes(amenity.toLowerCase()),
        );

        if (!hasRequestedAmenities) {
          continue;
        }

        const totalPrice = nightlyPrices.reduce(
          (total, price) => total + price,
          0,
        );

        availableRooms.push({
          ...room.toObject(),
          nightlyPrices,
          totalPrice,
        });
      }

      if (availableRooms.length > 0) {
        const cheapestRoomPrice = Math.min(
          ...availableRooms.map((room) => room.pricePerNight),
        );

        results.push({
          ...hotel.toObject(),
          availableRooms,
          cheapestRoomPrice,
        });
      }
    }

    if (query.sortBy === 'price') {
      results.sort((a, b) =>
        query.sortOrder === 'desc'
          ? b.cheapestRoomPrice - a.cheapestRoomPrice
          : a.cheapestRoomPrice - b.cheapestRoomPrice,
      );
    } else {
      results.sort((a, b) => {
        const comparison = a.name.localeCompare(b.name);

        return query.sortOrder === 'desc'
          ? -comparison
          : comparison;
      });
    }

    return {
      destination: query.destination,
      checkIn: query.checkIn,
      checkOut: query.checkOut,
      guests: query.guests,
      totalHotels: results.length,
      hotels: results,
    };
  }

  async getAvailableRooms(
    hotelId: string,
    query: SearchAvailableRoomsDto,
  ) {
    const hotel = await this.hotelModel.findById(hotelId).exec();

    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    const checkIn = new Date(
      `${query.checkIn.slice(0, 10)}T00:00:00.000Z`,
    );

    const checkOut = new Date(
      `${query.checkOut.slice(0, 10)}T00:00:00.000Z`,
    );

    if (
      Number.isNaN(checkIn.getTime()) ||
      Number.isNaN(checkOut.getTime()) ||
      checkOut <= checkIn
    ) {
      throw new BadRequestException(
        'Check-out date must be after check-in date',
      );
    }

    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw new BadRequestException(
        'Minimum price cannot be greater than maximum price',
      );
    }

    const requiredDates: Date[] = [];

    for (
      const date = new Date(checkIn);
      date < checkOut;
      date.setUTCDate(date.getUTCDate() + 1)
    ) {
      requiredDates.push(new Date(date));
    }

    const rooms = await this.roomModel.find({
      hotelId: hotel._id,
      status: RoomStatus.ACTIVE,
      capacity: { $gte: query.guests },
    }).exec();

    const availableRooms = [];

    for (const room of rooms) {
      const roomNights = await this.roomNightModel.find({
        roomId: room._id,
        date: { $gte: checkIn, $lt: checkOut },
      }).sort({ date: 1 }).exec();

      if (
        roomNights.length !== requiredDates.length ||
        roomNights.some(
          (night, index) =>
            night.status !== RoomNightStatus.AVAILABLE ||
            night.date.getTime() !== requiredDates[index].getTime(),
        )
      ) {
        continue;
      }

      const nightlyPrices = roomNights.map(
        (night) => night.pricePerNight ?? room.pricePerNight,
      );

      const totalPrice = nightlyPrices.reduce(
        (total, price) => total + price,
        0,
      );

      if (
        query.minPrice !== undefined &&
        totalPrice < query.minPrice
      ) {
        continue;
      }

      if (
        query.maxPrice !== undefined &&
        totalPrice > query.maxPrice
      ) {
        continue;
      }

      availableRooms.push({
        ...room.toObject(),
        nightlyPrices,
        totalPrice,
      });
    }

    return {
      hotelId: hotel._id,
      hotelName: hotel.name,
      checkIn: query.checkIn,
      checkOut: query.checkOut,
      guests: query.guests,
      totalAvailableRooms: availableRooms.length,
      availableRooms,
    };
  }

  // HTL-22: Get all reservations belonging to a hotel
  async getHotelReservations(hotelId: string) {
    const hotel = await this.hotelModel.findById(hotelId).exec();

    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    const reservations = await this.hotelBookingModel
      .find({ hotelId: hotel._id })
      .sort({ createdAt: -1 })
      .exec();

    return {
      hotelId: hotel._id,
      hotelName: hotel.name,
      totalReservations: reservations.length,
      reservations,
    };
  }
   
 
  // HTL-16, HTL-18: Create a hotel booking with multiple rooms
  async createBooking(
    dto: CreateHotelBookingDto,
    userId: string,
  ) {
    const checkIn = new Date(
      `${dto.checkIn.slice(0, 10)}T00:00:00.000Z`,
    );

    const checkOut = new Date(
      `${dto.checkOut.slice(0, 10)}T00:00:00.000Z`,
    );

    if (
      Number.isNaN(checkIn.getTime()) ||
      Number.isNaN(checkOut.getTime()) ||
      checkOut <= checkIn
    ) {
      throw new BadRequestException(
        'Check-out must be after check-in',
      );
    }

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (checkIn < today) {
      throw new BadRequestException(
        'Check-in date cannot be in the past',
      );
    }

    const roomIds = [...new Set(dto.roomIds)];

    if (roomIds.length !== dto.roomIds.length) {
      throw new BadRequestException(
        'Duplicate room IDs are not allowed',
      );
    }

    const requiredDates: Date[] = [];

    for (
      const date = new Date(checkIn);
      date < checkOut;
      date.setUTCDate(date.getUTCDate() + 1)
    ) {
      requiredDates.push(new Date(date));
    }

    // Temporary hold duration from the requirements sheet: 10 minutes.
    const holdMinutes =
      Number(process.env.HOTEL_HOLD_DURATION_MINUTES ?? 10) || 10;
    const bookingHoldExpiresAt = new Date(
      Date.now() + holdMinutes * 60 * 1000,
    );

    const session = await this.connection.startSession();

    let createdBooking: any;

    try {
      await session.withTransaction(async () => {
        const hotel = await this.hotelModel
          .findById(dto.hotelId)
          .session(session)
          .exec();

        if (!hotel || hotel.status !== HotelStatus.ACTIVE) {
          throw new NotFoundException(
            'Active hotel not found',
          );
        }

        const rooms = await this.roomModel
          .find({
            _id: { $in: roomIds },
            hotelId: hotel._id,
            status: RoomStatus.ACTIVE,
          })
          .session(session)
          .exec();

        if (rooms.length !== roomIds.length) {
          throw new BadRequestException(
            'One or more rooms do not belong to this hotel or are inactive',
          );
        }

        const totalCapacity = rooms.reduce(
          (total, room) => total + room.capacity,
          0,
        );

        if (dto.guests > totalCapacity) {
          throw new BadRequestException(
            'Selected rooms cannot accommodate all guests',
          );
        }

       const bookingRoomIds = rooms.map((room) => room._id);

const roomNights = await this.roomNightModel
  .find({
    roomId: { $in: bookingRoomIds },
    date: { $gte: checkIn, $lt: checkOut },
  })
  .sort({ date: 1 })
  .session(session)
  .exec();
        const expectedNightCount =
          rooms.length * requiredDates.length;


        if (roomNights.length !== expectedNightCount) {
          throw new ConflictException(
            'Availability is missing for one or more selected rooms or dates',
          );
        }

        const now = new Date();

        const bookedRooms = rooms.map((room) => {
          const nights = roomNights
            .filter(
              (night) =>
                night.roomId.toString() ===
                room._id.toString(),
            )
            .sort(
              (a, b) =>
                a.date.getTime() - b.date.getTime(),
            );

          if (nights.length !== requiredDates.length) {
            throw new ConflictException(
              `Availability is incomplete for room ${room.roomNumber}`,
            );
          }

          for (let i = 0; i < requiredDates.length; i++) {
            if (
              nights[i].date.getTime() !==
              requiredDates[i].getTime()
            ) {
              throw new ConflictException(
                `Availability is incomplete for room ${room.roomNumber}`,
              );
            }

            const available =
              nights[i].status === RoomNightStatus.AVAILABLE;

            const nightHoldExpiresAt =
              nights[i].holdExpiresAt;

            const expiredHold =
              nights[i].status === RoomNightStatus.HELD &&
              nightHoldExpiresAt instanceof Date &&
              nightHoldExpiresAt.getTime() <= now.getTime();

            if (!available && !expiredHold) {
              throw new ConflictException(
                `Room ${room.roomNumber} is unavailable on ${requiredDates[i].toISOString().slice(0, 10)}`,
              );
            }
          }

          const nightlyPrices = nights.map(
            (night) =>
              night.pricePerNight ?? room.pricePerNight,
          );

          return {
            roomId: room._id,
            roomNumber: room.roomNumber,
            nightlyPrices,
            totalPrice: nightlyPrices.reduce(
              (total, price) => total + price,
              0,
            ),
          };
        });

        const totalPrice = bookedRooms.reduce(
          (total, room) => total + room.totalPrice,
          0,
        );

        const booking = new this.hotelBookingModel({
          userId,
          hotelId: hotel._id,
          rooms: bookedRooms,
          checkIn,
          checkOut,
          guests: dto.guests,
          totalPrice,
          bookingStatus:
            HotelBookingStatus.PENDING_PAYMENT,
          paymentStatus: HotelPaymentStatus.PENDING,
          holdExpiresAt: bookingHoldExpiresAt,
        });

        await booking.save({ session });

        const nightIds = roomNights.map(
          (night) => night._id,
        );

        const holdResult = await this.roomNightModel.updateMany(
          {
            _id: { $in: nightIds },
            $or: [
              { status: RoomNightStatus.AVAILABLE },
              {
                status: RoomNightStatus.HELD,
                holdExpiresAt: { $lte: now },
              },
            ],
          },
          {
            $set: {
              status: RoomNightStatus.HELD,
              holdBookingId: booking._id,
              holdExpiresAt: bookingHoldExpiresAt,
            },
          },
          { session },
        );

        if (holdResult.modifiedCount !== expectedNightCount) {
          throw new ConflictException(
            'One or more rooms were reserved by another customer. Please try again.',
          );
        }

        createdBooking = booking;
      });

      return {
        message:
          'Hotel booking created successfully. Payment is pending.',
        booking: createdBooking,
      };
    } finally {
      await session.endSession();
    }
  }
async getUserBookings(userId: string) {
  const bookings = await this.hotelBookingModel
    .find({ userId })
    .sort({ createdAt: -1 })
    .exec();

  return {
    totalBookings: bookings.length,
    bookings,
  };
}
async getBookingById(bookingId: string, userId: string) {
  const booking = await this.hotelBookingModel
    .findOne({
      _id: bookingId,
      userId,
    })
    .exec();

  if (!booking) {
    throw new NotFoundException('Hotel booking not found');
  }

  return booking;
}


async confirm(bookingId: string) {
  const session = await this.connection.startSession();

  try {
    let confirmedBooking: HotelBookingDocument | null = null;

    await session.withTransaction(async () => {
      const booking = await this.hotelBookingModel
        .findById(bookingId)
        .session(session)
        .exec();

      if (!booking) {
        throw new NotFoundException('Hotel booking not found');
      }

      if (booking.bookingStatus !== HotelBookingStatus.PENDING_PAYMENT) {
        throw new ConflictException(
          'Only pending payment bookings can be confirmed',
        );
      }

      const now = new Date();

      if (
        !booking.holdExpiresAt ||
        booking.holdExpiresAt.getTime() <= now.getTime()
      ) {
        throw new ConflictException(
          'Booking payment hold has expired',
        );
      }

      const expectedNightCount = booking.rooms.reduce(
        (total, room) => total + room.nightlyPrices.length,
        0,
      );

      const heldNights = await this.roomNightModel
        .find({
          holdBookingId: booking._id,
          status: RoomNightStatus.HELD,
          holdExpiresAt: { $gt: now },
        })
        .session(session)
        .exec();

      if (heldNights.length !== expectedNightCount) {
        throw new ConflictException(
          'Some held rooms are missing or their holds have expired',
        );
      }

      const result = await this.roomNightModel.updateMany(
        {
          holdBookingId: booking._id,
          status: RoomNightStatus.HELD,
          holdExpiresAt: { $gt: now },
        },
        {
          $set: { status: RoomNightStatus.BOOKED },
          $unset: {
            holdBookingId: 1,
            holdExpiresAt: 1,
          },
        },
        { session },
      );

      if (result.modifiedCount !== expectedNightCount) {
        throw new ConflictException(
          'Could not confirm all reserved room nights',
        );
      }

      booking.bookingStatus = HotelBookingStatus.CONFIRMED;
      booking.paymentStatus = HotelPaymentStatus.PAID;

      await booking.save({ session });

      confirmedBooking = booking;
    });

    return {
      message: 'Hotel booking confirmed successfully',
      booking: confirmedBooking,
    };
  } finally {
    await session.endSession();
  }
}


async cancelBooking(bookingId: string, userId: string) {
  const booking = await this.hotelBookingModel.findOne({
    _id: bookingId,
    userId,
  }).exec();

  if (!booking) {
    throw new NotFoundException('Hotel booking not found');
  }

  if (booking.bookingStatus === HotelBookingStatus.CANCELLED) {
    throw new ConflictException('Booking is already cancelled');
  }

  const confirmed = booking.bookingStatus === HotelBookingStatus.CONFIRMED;
  if (!confirmed && booking.bookingStatus !== HotelBookingStatus.PENDING_PAYMENT) {
    throw new ConflictException('This booking can no longer be cancelled');
  }
  const now = new Date();
  if (confirmed && booking.checkIn.getTime() <= now.getTime()) {
    throw new ConflictException('The stay has already started, so it can no longer be cancelled');
  }
  // CONFIRMED: refund by days before check-in (100% / 50% / 20% / 0%)
  const refund = confirmed ? hotelRefund(booking.totalPrice, booking.checkIn, now) : { percent: 0, amount: 0 };

  const session = await this.connection.startSession();

  try {
    await session.withTransaction(async () => {
      if (confirmed) {
        // booked nights do not keep the booking id: free them by room and stay dates
        for (const room of booking.rooms) {
          await this.roomNightModel.updateMany(
            {
              roomId: room.roomId,
              date: { $gte: booking.checkIn, $lt: booking.checkOut },
              status: RoomNightStatus.BOOKED,
            },
            { $set: { status: RoomNightStatus.AVAILABLE } },
            { session },
          );
        }
      } else {
        await this.roomNightModel.updateMany(
          {
            holdBookingId: booking._id,
            status: RoomNightStatus.HELD,
          },
          {
            $set: { status: RoomNightStatus.AVAILABLE },
            $unset: {
              holdBookingId: 1,
              holdExpiresAt: 1,
            },
          },
          { session },
        );
      }

      booking.bookingStatus = HotelBookingStatus.CANCELLED;
      booking.paymentStatus = confirmed
        ? refund.amount > 0 ? HotelPaymentStatus.REFUNDED : HotelPaymentStatus.PAID
        : HotelPaymentStatus.FAILED;
      booking.cancelledAt = now;
      booking.refundAmount = refund.amount;
      booking.refundPercent = refund.percent;

      await booking.save({ session });
    });
  } finally {
    await session.endSession();
  }

  let refundIssued = false;
  if (confirmed && refund.amount > 0) {
    try {
      const refunds = this.moduleRef.get(RefundsService, { strict: false });
      await refunds.issueForBooking(BookingType.HOTEL, String(booking._id), refund.amount);
      refundIssued = true;
    } catch (error) {
      // the cancellation stands; the refund can be retried from the payment
      console.error(`Hotel booking ${String(booking._id)}: refund not issued: ${String(error)}`);
    }
  }

  return {
    message: confirmed
      ? refund.amount > 0
        ? `Booking cancelled. ${refund.percent}% refund: ${refund.amount} EGP.`
        : 'Booking cancelled. No refund (less than 1 day before check-in).'
      : 'Hotel booking cancelled successfully',
    booking,
    refundAmount: refund.amount,
    refundPercent: refund.percent,
    refundIssued,
  };
}
@Cron(CronExpression.EVERY_30_SECONDS)
async releaseExpiredHolds() {
  const now = new Date();

  const expiredBookings = await this.hotelBookingModel
    .find({
      bookingStatus: HotelBookingStatus.PENDING_PAYMENT,
      holdExpiresAt: { $lte: now },
    })
    .select('_id')
    .exec();

  for (const candidate of expiredBookings) {
    const session = await this.connection.startSession();

    try {
      await session.withTransaction(async () => {
        // Check again in case payment was completed meanwhile.
        const booking = await this.hotelBookingModel
          .findOne({
            _id: candidate._id,
            bookingStatus: HotelBookingStatus.PENDING_PAYMENT,
            holdExpiresAt: { $lte: new Date() },
          })
          .session(session)
          .exec();

        if (!booking) return;

        // Release the rooms held by this expired booking.
        await this.roomNightModel.updateMany(
          {
            holdBookingId: booking._id,
            status: RoomNightStatus.HELD,
            holdExpiresAt: { $lte: new Date() },
          },
          {
            $set: { status: RoomNightStatus.AVAILABLE },
            $unset: {
              holdBookingId: 1,
              holdExpiresAt: 1,
            },
          },
          { session },
        );

        // Mark the booking as expired.
        booking.bookingStatus = HotelBookingStatus.EXPIRED;
        booking.paymentStatus = HotelPaymentStatus.FAILED;

        await booking.save({ session });
      });
    } finally {
      await session.endSession();
    }
  }
}
}
