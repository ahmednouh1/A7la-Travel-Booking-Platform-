import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import PDFDocument from 'pdfkit';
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
  let itinerary: {
    _id: Types.ObjectId;
    title: string;
    country: string;
    startDate: Date;
    days: {
      _id: Types.ObjectId;
      dayNumber: number;
      city: string;
      date: Date;
      activities: { title: string }[];
      budgets: { category: string; amount: number; currency: string }[];
    }[];
    bookings: { bookingType: string; bookingId: Types.ObjectId; dayId?: Types.ObjectId }[];
    save: jest.Mock;
  };
  let hotelBookingFindOne: jest.Mock;
  let flightBookingFindOne: jest.Mock;
  let transportAggregate: jest.Mock;
  let service: ItineraryBonusesService;

  beforeEach(() => {
    itinerary = {
      _id: new Types.ObjectId(itineraryId),
      title: 'Egypt trip',
      country: 'Egypt',
      startDate: new Date('2026-12-20'),
      days: [{
        _id: dayId,
        dayNumber: 1,
        city: 'Cairo',
        date: new Date('2026-12-20'),
        activities: [],
        budgets: [],
      }],
      bookings: [],
      save: jest.fn().mockResolvedValue(undefined),
    };
    hotelBookingFindOne = jest.fn().mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: bookingId }),
    });
    flightBookingFindOne = jest.fn().mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: bookingId }),
    });
    transportAggregate = jest.fn().mockResolvedValue([
      { fromCity: 'Cairo', toCity: 'Luxor', mode: 'train', amount: 100, currency: 'EGP', notes: 'Evening train' },
    ]);
    const connection = {
      models: {
        HotelBooking: { findOne: hotelBookingFindOne },
        FlightBooking: { findOne: flightBookingFindOne },
      },
    };
    const itineraries = { findOwned: jest.fn().mockResolvedValue(itinerary) };
    service = new ItineraryBonusesService({} as any, { aggregate: transportAggregate } as any, connection as any, itineraries as any);
  });

  it('attaches a confirmed hotel booking to a day in the owned itinerary', async () => {
    const result = await service.attachBooking(
      itineraryId,
      { bookingType: 'hotel', bookingId, dayId: String(dayId) },
      user,
    );

    expect(hotelBookingFindOne).toHaveBeenCalledWith({
      _id: bookingId,
      // ids are saved as text or ObjectId (Mongoose 9 Mixed): both forms must match
      userId: { $in: [user.userId, new Types.ObjectId(user.userId)] },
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
      // ids are saved as text or ObjectId (Mongoose 9 Mixed): both forms must match
      userId: { $in: [user.userId, new Types.ObjectId(user.userId)] },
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

  it('exports transport costs and attached booking references in the PDF', async () => {
    itinerary.bookings.push({
      bookingType: 'flight',
      bookingId: new Types.ObjectId(bookingId),
      dayId,
    });
    const textSpy = jest.spyOn(PDFDocument.prototype, 'text');

    try {
      const pdf = await service.createPdf(itineraryId, user);
      const writtenText = textSpy.mock.calls.map(([text]) => String(text)).join('\n');

      expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
      const pipeline = transportAggregate.mock.calls[0][0];
      expect(pipeline[0].$match.$or[0].itineraryId.toString()).toBe(String(itinerary._id));
      expect(pipeline[0].$match.$or[1].itineraryId).toBe(String(itinerary._id));
      expect(pipeline[1]).toEqual({ $sort: { createdAt: 1 } });
      expect(writtenText).toContain('Intercity transport costs');
      expect(writtenText).toContain('Cairo to Luxor (train): 100 EGP - Evening train');
      expect(writtenText).toContain('Attached bookings');
      expect(writtenText).toContain(`flight booking ${bookingId} · Day 1: Cairo`);
    } finally {
      textSpy.mockRestore();
    }
  });
});
