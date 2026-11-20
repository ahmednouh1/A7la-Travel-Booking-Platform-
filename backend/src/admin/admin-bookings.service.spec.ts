import { BadRequestException } from '@nestjs/common';
import { AdminBookingsService } from './admin-bookings.service';

const makeQuery = (result: unknown) => {
  const query = {
    sort: jest.fn(),
    limit: jest.fn(),
    lean: jest.fn(),
    exec: jest.fn().mockResolvedValue(result),
  };

  query.sort.mockReturnValue(query);
  query.limit.mockReturnValue(query);
  query.lean.mockReturnValue(query);

  return query;
};

describe('AdminBookingsService', () => {
  let service: AdminBookingsService;

  const flightModel = {
    find: jest.fn(),
    countDocuments: jest.fn(),
  };

  const hotelModel = {
    find: jest.fn(),
    countDocuments: jest.fn(),
  };

  const flightDate1 = new Date('2026-11-20T10:00:00.000Z');
  const flightDate2 = new Date('2026-11-19T10:00:00.000Z');
  const hotelDate1 = new Date('2026-11-20T09:00:00.000Z');
  const hotelDate2 = new Date('2026-11-19T09:00:00.000Z');

  beforeEach(() => {
    jest.resetAllMocks();

    service = new AdminBookingsService(
      flightModel as any,
      hotelModel as any,
    );

    flightModel.find.mockReturnValue(
      makeQuery([
        {
          _id: 'flight-1',
          userId: 'user-1',
          flightId: 'actual-flight-1',
          status: 'CONFIRMED',
          createdAt: flightDate1,
        },
        {
          _id: 'flight-2',
          userId: 'user-2',
          flightId: 'actual-flight-2',
          status: 'PENDING_PAYMENT',
          createdAt: flightDate2,
        },
      ]),
    );

    hotelModel.find.mockReturnValue(
      makeQuery([
        {
          _id: 'hotel-1',
          userId: 'user-3',
          hotelId: 'actual-hotel-1',
          bookingStatus: 'CONFIRMED',
          createdAt: hotelDate1,
        },
        {
          _id: 'hotel-2',
          userId: 'user-4',
          hotelId: 'actual-hotel-2',
          bookingStatus: 'PENDING_PAYMENT',
          createdAt: hotelDate2,
        },
      ]),
    );

    flightModel.countDocuments.mockReturnValue({
      exec: jest.fn().mockResolvedValue(2),
    });

    hotelModel.countDocuments.mockReturnValue({
      exec: jest.fn().mockResolvedValue(2),
    });
  });

  it('combines flight and hotel bookings and sorts newest first', async () => {
    const result = await service.listBookings({} as any);

    expect(result.total).toBe(4);
    expect(result.page).toBe(1);
    expect(result.limit).toBe(10);
    expect(result.pages).toBe(1);

    expect(result.items.map((item) => item.bookingType)).toEqual([
      'FLIGHT',
      'HOTEL',
      'FLIGHT',
      'HOTEL',
    ]);

    expect(result.items.map((item) => item._id)).toEqual([
      'flight-1',
      'hotel-1',
      'flight-2',
      'hotel-2',
    ]);

    expect(result.items[0].userId).toBe('user-1');
    expect((result.items[0] as any).flightId).toBe('actual-flight-1');
    expect((result.items[1] as any).hotelId).toBe('actual-hotel-1');
  });

  it('paginates globally after combining both collections', async () => {
    const result = await service.listBookings({
      page: 2,
      limit: 2,
    } as any);

    expect(result.total).toBe(4);
    expect(result.page).toBe(2);
    expect(result.limit).toBe(2);
    expect(result.pages).toBe(2);
    expect(result.items.map((item) => item._id)).toEqual([
      'flight-2',
      'hotel-2',
    ]);

    expect(flightModel.find().limit).toHaveBeenCalledWith(4);
    expect(hotelModel.find().limit).toHaveBeenCalledWith(4);
  });

  it('supports oldest-first sorting', async () => {
    const result = await service.listBookings({
      page: 1,
      limit: 10,
      sort: 'createdAt:asc',
    } as any);

    expect(result.items.map((item) => item._id)).toEqual([
      'hotel-2',
      'flight-2',
      'hotel-1',
      'flight-1',
    ]);

    expect(flightModel.find().sort).toHaveBeenCalledWith({
      createdAt: 1,
      _id: 1,
    });
  });

  it('rejects unsupported sort fields', async () => {
    await expect(
      service.listBookings({
        page: 1,
        limit: 10,
        sort: 'email:asc',
      } as any),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(flightModel.find).not.toHaveBeenCalled();
    expect(hotelModel.find).not.toHaveBeenCalled();
  });
});