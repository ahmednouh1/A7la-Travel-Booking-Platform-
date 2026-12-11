import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { FlightBookingsService } from '../flight-bookings/flight-bookings.service';
import { Airline } from '../flights/schemas/airline.schema';
import { Flight } from '../flights/schemas/flight.schema';
import { HotelBooking } from '../hotels/schemas/hotel-booking.schema';
import { Hotel, HotelStatus } from '../hotels/schemas/hotel.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { AdminProvidersService } from './admin-providers.service';

const chain = (result: unknown) => {
  const c: Record<string, jest.Mock> = {};
  for (const m of ['select', 'sort', 'lean']) c[m] = jest.fn().mockReturnValue(c);
  c.exec = jest.fn().mockResolvedValue(result);
  return c;
};

describe('AdminProvidersService.list', () => {
  const airlineModel = { find: jest.fn() };
  const hotelModel = { find: jest.fn() };
  let service: AdminProvidersService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        AdminProvidersService,
        { provide: getModelToken(Airline.name), useValue: airlineModel },
        { provide: getModelToken(Flight.name), useValue: {} },
        { provide: getModelToken(Hotel.name), useValue: hotelModel },
        { provide: getModelToken(HotelBooking.name), useValue: {} },
        { provide: FlightBookingsService, useValue: {} },
        { provide: NotificationsService, useValue: {} },
        { provide: AuditLogsService, useValue: { log: jest.fn() } },
      ],
    }).compile();
    service = moduleRef.get(AdminProvidersService);
  });

  it('returns active and inactive airlines and hotels in one list', async () => {
    const a1 = new Types.ObjectId();
    const a2 = new Types.ObjectId();
    const h1 = new Types.ObjectId();
    airlineModel.find.mockReturnValue(
      chain([
        { _id: a1, name: 'Sky Air', isActive: true },
        { _id: a2, name: 'Old Air', isActive: false },
      ]),
    );
    hotelModel.find.mockReturnValue(chain([{ _id: h1, name: 'Nile Hotel', status: HotelStatus.INACTIVE }]));

    const result = await service.list();

    expect(result.total).toBe(3);
    expect(result.items).toEqual([
      { providerType: 'airline', id: String(a1), name: 'Sky Air', isActive: true },
      { providerType: 'airline', id: String(a2), name: 'Old Air', isActive: false },
      { providerType: 'hotel', id: String(h1), name: 'Nile Hotel', isActive: false },
    ]);
  });

  it('returns an empty list when there are no providers', async () => {
    airlineModel.find.mockReturnValue(chain([]));
    hotelModel.find.mockReturnValue(chain([]));
    expect(await service.list()).toEqual({ items: [], total: 0 });
  });
});