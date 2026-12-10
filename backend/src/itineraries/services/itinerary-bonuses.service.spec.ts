import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { Role } from '../../common/role.enum';
import { ItineraryBonusesService } from './itinerary-bonuses.service';

const user = {
  userId: new Types.ObjectId().toString(),
  email: 'traveler@test.com',
  role: Role.USER,
};
const itineraryId = new Types.ObjectId().toString();
const dayId = new Types.ObjectId();
const bookingId = new Types.ObjectId().toString();

describe('ItineraryBonusesService', () => {
  let itinerary: { days: { _id: Types.ObjectId }[]; bookings: { bookingType: string; bookingId: Types.ObjectId; dayId?: Types.ObjectId }[]; save: jest.Mock };
  let hotelBookingFindOne: jest.Mock;
  let flightBookingFindOne: jest.Mock;
  let service: ItineraryBonusesService;

  beforeEach(() => {
    itinerary = { days: [{ _id: dayId }], bookings: [], save: jest.fn().mockResolvedValue(undefined) };
    hotelBookingFindOne = jest.fn().mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: bookingId }),
    });
    flightBookingFindOne = jest.fn().mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: bookingId }),
    });
    const connection = {
      models: {
        HotelBooking: { findOne: hotelBookingFindOne },
        FlightBooking: { findOne: flightBookingFindOne },
      },
    };
    const itineraries = { findOwned: jest.fn().mockResolvedValue(itinerary) };
    service = new ItineraryBonusesService({} as any, connection as any, itineraries as any);
  });

  it('attaches a confirmed hotel booking to a day in the owned itinerary', async () => {
    const result = await service.attachBooking(
      itineraryId,
      { bookingType: 'hotel', bookingId, dayId: String(dayId) },
      user,
    );

    expect(hotelBookingFindOne).toHaveBeenCalledWith({
      _id: bookingId,
      userId: user.userId,
      bookingStatus: 'CONFIRMED',
    });
    expect(itinerary.bookings[0]).toEqual({
      bookingType: 'hotel',
      bookingId: new Types.ObjectId(bookingId),
      dayId,
    });
    expect(itinerary.save).toHaveBeenCalled();
    expect(result).toBe(itinerary.bookings);
  });

  it('attaches a confirmed flight booking owned by the user to a day', async () => {
    const result = await service.attachBooking(
      itineraryId,
      { bookingType: 'flight', bookingId, dayId: String(dayId) },
      user,
    );

    expect(flightBookingFindOne).toHaveBeenCalledWith({
      _id: bookingId,
      userId: user.userId,
      status: 'CONFIRMED',
    });
    expect(itinerary.bookings[0]).toEqual({
      bookingType: 'flight',
      bookingId: new Types.ObjectId(bookingId),
      dayId,
    });
    expect(itinerary.save).toHaveBeenCalled();
    expect(result).toBe(itinerary.bookings);
  });

  it('rejects a flight booking that is not confirmed or owned by the user', async () => {
    flightBookingFindOne.mockReturnValue({ lean: jest.fn().mockResolvedValue(null) });

    await expect(
      service.attachBooking(
        itineraryId,
        { bookingType: 'flight', bookingId, dayId: String(dayId) },
        user,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(itinerary.save).not.toHaveBeenCalled();
  });

  it('rejects a day that is not part of the itinerary', async () => {
    await expect(
      service.attachBooking(
        itineraryId,
        { bookingType: 'hotel', bookingId, dayId: new Types.ObjectId().toString() },
        user,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(hotelBookingFindOne).not.toHaveBeenCalled();
    expect(itinerary.save).not.toHaveBeenCalled();
  });
});
