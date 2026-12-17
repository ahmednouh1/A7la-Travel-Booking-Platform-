import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { ItineraryBonusesService } from './itinerary-bonuses.service';

const USER = '64b000000000000000000001';
const BOOKING = '64b0000000000000000000b1';
const DAY = new Types.ObjectId('64b0000000000000000000d1');

function setup(found: unknown) {
  const itinerary = {
    days: [{ _id: DAY }],
    bookings: [] as any[],
    save: jest.fn().mockResolvedValue(undefined),
  };
  const query = { lean: jest.fn().mockResolvedValue(found) };
  const FlightBooking = { findOne: jest.fn().mockReturnValue(query) };
  const HotelBooking = { findOne: jest.fn().mockReturnValue(query) };
  const service = new ItineraryBonusesService(
    {} as any,
    {} as any,
    { models: { FlightBooking, HotelBooking } } as any,
    { findOwned: jest.fn().mockResolvedValue(itinerary) } as any,
  );
  return { service, itinerary, FlightBooking, HotelBooking };
}

const user = { userId: USER, email: 'a@b.c', role: 'USER' } as any;

describe('ITN-27 attach a confirmed booking (bonus)', () => {
  it('finds a flight booking whose userId is saved as an ObjectId or as text', async () => {
    const { service, itinerary, FlightBooking } = setup({ _id: BOOKING });

    await service.attachBooking(
      'it1',
      { bookingType: 'flight', bookingId: BOOKING, dayId: String(DAY) },
      user,
    );

    const filter = FlightBooking.findOne.mock.calls[0][0];
    expect(filter.status).toBe('CONFIRMED');
    const forms = (filter.userId as { $in: unknown[] }).$in.map(String);
    expect(forms).toEqual([USER, USER]); // the text form and the ObjectId form
    expect(
      (filter.userId as { $in: unknown[] }).$in.some(
        (v) => v instanceof Types.ObjectId,
      ),
    ).toBe(true);
    expect(itinerary.bookings).toHaveLength(1);
    expect(itinerary.save).toHaveBeenCalled();
  });

  it('matches hotel bookings in both forms too', async () => {
    const { service, HotelBooking } = setup({ _id: BOOKING });
    await service.attachBooking(
      'it1',
      { bookingType: 'hotel', bookingId: BOOKING, dayId: String(DAY) },
      user,
    );
    const filter = HotelBooking.findOne.mock.calls[0][0];
    expect(filter.bookingStatus).toBe('CONFIRMED');
    expect((filter.userId as { $in: unknown[] }).$in).toHaveLength(2);
  });

  it("refuses a booking that is not the user's confirmed booking, and a double attach", async () => {
    const missing = setup(null);
    await expect(
      missing.service.attachBooking(
        'it1',
        { bookingType: 'flight', bookingId: BOOKING, dayId: String(DAY) },
        user,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    const { service } = setup({ _id: BOOKING });
    const dto = {
      bookingType: 'flight' as const,
      bookingId: BOOKING,
      dayId: String(DAY),
    };
    await service.attachBooking('it1', dto, user);
    await expect(
      service.attachBooking('it1', dto, user),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
