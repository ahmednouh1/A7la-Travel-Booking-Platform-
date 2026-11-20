import { BadRequestException, ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { FlightBookingsService } from '../flight-bookings/flight-bookings.service';
import { Airline } from '../flights/schemas/airline.schema';
import { Flight } from '../flights/schemas/flight.schema';
import { HotelBooking, HotelBookingStatus } from '../hotels/schemas/hotel-booking.schema';
import { Hotel, HotelStatus } from '../hotels/schemas/hotel.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { AdminProvidersService } from './admin-providers.service';

const ADMIN_ID = '507f1f77bcf86cd799439011';
const PROVIDER_ID = '507f1f77bcf86cd799439021';
const USER_A = '507f1f77bcf86cd799439031';
const USER_B = '507f1f77bcf86cd799439032';
const FLIGHT_1 = new Types.ObjectId('507f1f77bcf86cd799439041');
const FLIGHT_2 = new Types.ObjectId('507f1f77bcf86cd799439042');

type QueryMock = Record<string, jest.Mock>;

const chain = (result: unknown): QueryMock => {
  const c: QueryMock = {};
  for (const m of ['select', 'lean']) {
    c[m] = jest.fn().mockReturnValue(c);
  }
  c.exec = jest.fn().mockResolvedValue(result);
  return c;
};

describe('AdminProvidersService', () => {
  let service: AdminProvidersService;
  let loggerError: jest.SpyInstance;

  const airlineModel = { findOneAndUpdate: jest.fn(), exists: jest.fn() };
  const hotelModel = { findOneAndUpdate: jest.fn(), exists: jest.fn() };
  const flightModel = { find: jest.fn() };
  const hotelBookingModel = { distinct: jest.fn() };
  const flightBookings = { findConfirmedUserIdsForFlights: jest.fn() };
  const notifications = { create: jest.fn() };
  const audit = { log: jest.fn() };

  const distinctResult = (ids: unknown[]) => ({ exec: jest.fn().mockResolvedValue(ids) });

  beforeEach(async () => {
    jest.resetAllMocks();
    loggerError = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    airlineModel.findOneAndUpdate.mockReturnValue(chain({ name: 'Sky Air' }));
    hotelModel.findOneAndUpdate.mockReturnValue(chain({ name: 'Grand Hotel' }));
    flightModel.find.mockReturnValue(chain([{ _id: FLIGHT_1 }, { _id: FLIGHT_2 }]));
    flightBookings.findConfirmedUserIdsForFlights.mockResolvedValue([USER_A, USER_B]);
    hotelBookingModel.distinct.mockReturnValue(distinctResult([USER_A, USER_B]));
    notifications.create.mockResolvedValue({});
    audit.log.mockResolvedValue(undefined);

    const moduleRef = await Test.createTestingModule({
      providers: [
        AdminProvidersService,
        { provide: getModelToken(Airline.name), useValue: airlineModel },
        { provide: getModelToken(Flight.name), useValue: flightModel },
        { provide: getModelToken(Hotel.name), useValue: hotelModel },
        { provide: getModelToken(HotelBooking.name), useValue: hotelBookingModel },
        { provide: FlightBookingsService, useValue: flightBookings },
        { provide: NotificationsService, useValue: notifications },
        { provide: AuditLogsService, useValue: audit },
      ],
    }).compile();
    service = moduleRef.get(AdminProvidersService);
  });

  afterEach(() => {
    loggerError.mockRestore();
  });

  describe('airline deactivation', () => {
    it('uses a conditional update, notifies future-booking users and audits', async () => {
      const res = await service.deactivate(ADMIN_ID, 'airline', PROVIDER_ID);

      const [filter, update] = airlineModel.findOneAndUpdate.mock.calls[0];
      expect(String(filter._id)).toBe(PROVIDER_ID);
      expect(filter.isActive).toBe(true);
      expect(update).toEqual({ $set: { isActive: false } });

      const flightFilter = flightModel.find.mock.calls[0][0];
      expect(String(flightFilter.airlineId)).toBe(PROVIDER_ID);
      expect(flightFilter.departureAt.$gt).toBeInstanceOf(Date);
      expect(flightFilter.status).toEqual({ $ne: 'CANCELLED' });
      expect(flightBookings.findConfirmedUserIdsForFlights).toHaveBeenCalledWith([
        FLIGHT_1,
        FLIGHT_2,
      ]);

      expect(notifications.create).toHaveBeenCalledTimes(2);
      expect(notifications.create).toHaveBeenCalledWith(
        USER_A,
        'PROVIDER_DEACTIVATED',
        expect.stringContaining('remains valid'),
      );
      expect(notifications.create).toHaveBeenCalledWith(
        USER_B,
        'PROVIDER_DEACTIVATED',
        expect.stringContaining('remains valid'),
      );

      expect(audit.log).toHaveBeenCalledWith(
        ADMIN_ID,
        'PROVIDER_DEACTIVATED',
        'Airline',
        PROVIDER_ID,
        {
          providerType: 'airline',
          previousStatus: true,
          newStatus: false,
          notificationsSent: 2,
          notificationsFailed: 0,
        },
      );
      expect(res).toMatchObject({
        providerType: 'airline',
        providerId: PROVIDER_ID,
        name: 'Sky Air',
        previousStatus: true,
        newStatus: false,
        notificationsSent: 2,
        notificationsFailed: 0,
      });
    });

    it('deduplicates users returned more than once', async () => {
      flightBookings.findConfirmedUserIdsForFlights.mockResolvedValue([USER_A, USER_A, USER_B]);

      const res = await service.deactivate(ADMIN_ID, 'airline', PROVIDER_ID);

      expect(notifications.create).toHaveBeenCalledTimes(2);
      expect(res.notificationsSent).toBe(2);
    });

    it('notifies nobody when there are no future flights', async () => {
      flightModel.find.mockReturnValue(chain([]));
      flightBookings.findConfirmedUserIdsForFlights.mockResolvedValue([]);

      const res = await service.deactivate(ADMIN_ID, 'airline', PROVIDER_ID);

      expect(flightBookings.findConfirmedUserIdsForFlights).toHaveBeenCalledWith([]);
      expect(notifications.create).not.toHaveBeenCalled();
      expect(res).toMatchObject({ notificationsSent: 0, notificationsFailed: 0 });
    });
  });

  describe('airline reactivation', () => {
    it('sets isActive true, sends no notifications and audits', async () => {
      const res = await service.reactivate(ADMIN_ID, 'airline', PROVIDER_ID);

      const [filter, update] = airlineModel.findOneAndUpdate.mock.calls[0];
      expect(filter.isActive).toBe(false);
      expect(update).toEqual({ $set: { isActive: true } });
      expect(flightModel.find).not.toHaveBeenCalled();
      expect(flightBookings.findConfirmedUserIdsForFlights).not.toHaveBeenCalled();
      expect(notifications.create).not.toHaveBeenCalled();
      expect(audit.log).toHaveBeenCalledWith(
        ADMIN_ID,
        'PROVIDER_REACTIVATED',
        'Airline',
        PROVIDER_ID,
        { providerType: 'airline', previousStatus: false, newStatus: true },
      );
      expect(res).toMatchObject({ newStatus: true, notificationsSent: 0, notificationsFailed: 0 });
    });
  });

  describe('hotel deactivation', () => {
    it('sets INACTIVE, queries future confirmed bookings, notifies and audits', async () => {
      hotelBookingModel.distinct.mockReturnValue(distinctResult([USER_A, USER_A, USER_B]));

      const res = await service.deactivate(ADMIN_ID, 'hotel', PROVIDER_ID);

      const [filter, update] = hotelModel.findOneAndUpdate.mock.calls[0];
      expect(filter.status).toBe(HotelStatus.ACTIVE);
      expect(update).toEqual({ $set: { status: HotelStatus.INACTIVE } });

      const [field, bookingFilter] = hotelBookingModel.distinct.mock.calls[0];
      expect(field).toBe('userId');
      expect(String(bookingFilter.hotelId)).toBe(PROVIDER_ID);
      expect(bookingFilter.bookingStatus).toBe(HotelBookingStatus.CONFIRMED);
      expect(bookingFilter.checkIn.$gt).toBeInstanceOf(Date);

      expect(notifications.create).toHaveBeenCalledTimes(2); // deduplicated
      expect(audit.log).toHaveBeenCalledWith(
        ADMIN_ID,
        'PROVIDER_DEACTIVATED',
        'Hotel',
        PROVIDER_ID,
        {
          providerType: 'hotel',
          previousStatus: HotelStatus.ACTIVE,
          newStatus: HotelStatus.INACTIVE,
          notificationsSent: 2,
          notificationsFailed: 0,
        },
      );
      expect(res).toMatchObject({ name: 'Grand Hotel', notificationsSent: 2 });
    });
  });

  describe('hotel reactivation', () => {
    it('sets ACTIVE, sends no notifications and audits', async () => {
      await service.reactivate(ADMIN_ID, 'hotel', PROVIDER_ID);

      const [filter, update] = hotelModel.findOneAndUpdate.mock.calls[0];
      expect(filter.status).toBe(HotelStatus.INACTIVE);
      expect(update).toEqual({ $set: { status: HotelStatus.ACTIVE } });
      expect(hotelBookingModel.distinct).not.toHaveBeenCalled();
      expect(notifications.create).not.toHaveBeenCalled();
      expect(audit.log).toHaveBeenCalledWith(
        ADMIN_ID,
        'PROVIDER_REACTIVATED',
        'Hotel',
        PROVIDER_ID,
        {
          providerType: 'hotel',
          previousStatus: HotelStatus.INACTIVE,
          newStatus: HotelStatus.ACTIVE,
        },
      );
    });
  });

  describe('validation and conflicts', () => {
    it.each(['car', 'AIRLINE', ''])('rejects invalid type "%s" with 400', async (type) => {
      await expect(service.deactivate(ADMIN_ID, type, PROVIDER_ID)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(airlineModel.findOneAndUpdate).not.toHaveBeenCalled();
      expect(hotelModel.findOneAndUpdate).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    });

    it.each(['not-an-id', '123', '507f1f77bcf86cd79943901z', ''])(
      'rejects invalid id "%s" with 400',
      async (id) => {
        await expect(service.reactivate(ADMIN_ID, 'airline', id)).rejects.toBeInstanceOf(
          BadRequestException,
        );
        expect(airlineModel.findOneAndUpdate).not.toHaveBeenCalled();
        expect(audit.log).not.toHaveBeenCalled();
      },
    );

    it.each([
      ['airline', airlineModel],
      ['hotel', hotelModel],
    ])('returns 404 for a missing %s', async (type, model) => {
      model.findOneAndUpdate.mockReturnValue(chain(null));
      model.exists.mockResolvedValue(null);

      await expect(service.deactivate(ADMIN_ID, type, PROVIDER_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(notifications.create).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    });

    it.each([
      ['airline', airlineModel, 'deactivate'],
      ['airline', airlineModel, 'reactivate'],
      ['hotel', hotelModel, 'deactivate'],
      ['hotel', hotelModel, 'reactivate'],
    ] as const)(
      'returns 409 for %s already in the target state or changed concurrently (%s)',
      async (type, model, action) => {
        model.findOneAndUpdate.mockReturnValue(chain(null));
        model.exists.mockResolvedValue({ _id: PROVIDER_ID });

        await expect(service[action](ADMIN_ID, type, PROVIDER_ID)).rejects.toBeInstanceOf(
          ConflictException,
        );
        expect(notifications.create).not.toHaveBeenCalled();
        expect(audit.log).not.toHaveBeenCalled();
      },
    );
  });

  describe('notification failures', () => {
    it('logs each failure, keeps the deactivation and reports counts', async () => {
      notifications.create.mockImplementation((userId: string) =>
        userId === USER_A ? Promise.reject(new Error('db down')) : Promise.resolve({}),
      );

      const res = await service.deactivate(ADMIN_ID, 'airline', PROVIDER_ID);

      expect(airlineModel.findOneAndUpdate).toHaveBeenCalledTimes(1); // no rollback write
      expect(loggerError).toHaveBeenCalledTimes(1);
      expect(loggerError.mock.calls[0][0]).toContain(USER_A);
      expect(res).toMatchObject({ notificationsSent: 1, notificationsFailed: 1, newStatus: false });
      expect(audit.log).toHaveBeenCalledWith(
        ADMIN_ID,
        'PROVIDER_DEACTIVATED',
        'Airline',
        PROVIDER_ID,
        expect.objectContaining({ notificationsSent: 1, notificationsFailed: 1 }),
      );
    });

    it('logs a recipient-lookup failure and still completes the deactivation', async () => {
      flightBookings.findConfirmedUserIdsForFlights.mockRejectedValue(new Error('lookup failed'));

      const res = await service.deactivate(ADMIN_ID, 'airline', PROVIDER_ID);

      expect(loggerError).toHaveBeenCalledTimes(1);
      expect(notifications.create).not.toHaveBeenCalled();
      expect(res).toMatchObject({ newStatus: false, notificationsSent: 0, notificationsFailed: 0 });
      expect(audit.log).toHaveBeenCalledWith(
        ADMIN_ID,
        'PROVIDER_DEACTIVATED',
        'Airline',
        PROVIDER_ID,
        expect.objectContaining({ recipientLookupFailed: true }),
      );
    });
  });
});