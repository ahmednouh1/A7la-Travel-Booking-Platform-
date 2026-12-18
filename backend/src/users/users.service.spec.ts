import { ConflictException } from '@nestjs/common';
import { Types } from 'mongoose';
import { UsersService } from './users.service';
import { UserStatus } from './schemas/user.schema';

const USER_ID = new Types.ObjectId().toString();

/** Fake db: flightbookings -> flight ids, flights/hotelbookings -> counts. */
function setup({ flightIds = [] as unknown[], upcomingFlights = 0, upcomingHotels = 0 } = {}) {
  const collections: Record<string, Record<string, jest.Mock>> = {
    flightbookings: { distinct: jest.fn().mockResolvedValue(flightIds) },
    flights: { countDocuments: jest.fn().mockResolvedValue(upcomingFlights) },
    hotelbookings: { countDocuments: jest.fn().mockResolvedValue(upcomingHotels) },
  };
  const connection = { collection: jest.fn((name: string) => collections[name]) };
  const userModel = { findByIdAndUpdate: jest.fn().mockResolvedValue({ _id: USER_ID, status: UserStatus.DEACTIVATED }) };
  const service = new UsersService(userModel as any, connection as any);
  return { service, userModel, collections };
}

describe('UsersService.deactivate (ACC-12)', () => {
  it('blocks deactivation while a confirmed flight has not departed yet (409)', async () => {
    const { service, userModel } = setup({ flightIds: [new Types.ObjectId()], upcomingFlights: 1 });
    await expect(service.deactivate(USER_ID)).rejects.toThrow(ConflictException);
    await expect(service.deactivate(USER_ID)).rejects.toThrow(/1 upcoming flight booking/);
    expect(userModel.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it('blocks deactivation while a confirmed hotel stay is upcoming (409)', async () => {
    const { service, userModel } = setup({ upcomingHotels: 2 });
    await expect(service.deactivate(USER_ID)).rejects.toThrow(/2 upcoming hotel bookings/);
    expect(userModel.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it('only counts CONFIRMED bookings and matches both id forms', async () => {
    const { service, collections } = setup();
    await service.deactivate(USER_ID);
    const [, flightFilter] = collections.flightbookings.distinct.mock.calls[0];
    expect(flightFilter.status).toBe('CONFIRMED');
    expect(flightFilter.userId.$in.map(String)).toEqual([USER_ID, USER_ID]);
    const [hotelFilter] = collections.hotelbookings.countDocuments.mock.calls[0];
    expect(hotelFilter.bookingStatus).toBe('CONFIRMED');
    expect(hotelFilter.checkOut.$gt).toBeInstanceOf(Date);
  });

  it('deactivates when there are no upcoming confirmed bookings', async () => {
    const { service, userModel } = setup({ flightIds: [new Types.ObjectId()], upcomingFlights: 0 });
    await expect(service.deactivate(USER_ID)).resolves.toEqual(expect.objectContaining({ status: UserStatus.DEACTIVATED }));
    expect(userModel.findByIdAndUpdate).toHaveBeenCalledWith(USER_ID, { $set: { status: UserStatus.DEACTIVATED } }, { new: true });
  });
});
