import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthUser } from '../common/auth-user.interface';
import { Role } from '../common/role.enum';
import { RolesGuard } from '../common/roles.guard';
import { FlightBookingsService } from '../flight-bookings/flight-bookings.service';
import { Airline } from '../flights/schemas/airline.schema';
import { Flight } from '../flights/schemas/flight.schema';
import { HotelBooking } from '../hotels/schemas/hotel-booking.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { AdminProvidersController } from './admin-providers.controller';
import { AdminProvidersService } from './admin-providers.service';

const ADMIN_ID = '507f1f77bcf86cd799439011';
const PROVIDER_ID = '507f1f77bcf86cd799439021';
const base = '/api/admin/providers';

type QueryMock = Record<string, jest.Mock>;
const chain = (result: unknown): QueryMock => {
  const c: QueryMock = {};
  for (const m of ['select', 'lean']) {
    c[m] = jest.fn().mockReturnValue(c);
  }
  c.exec = jest.fn().mockResolvedValue(result);
  return c;
};

interface TestRequest {
  headers: Record<string, string | undefined>;
  user?: AuthUser;
}

/** Stand-in for JwtAuthGuard: no header => 401, otherwise sets req.user from x-test-role. */
const fakeJwtGuard: CanActivate = {
  canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<TestRequest>();
    const role = req.headers['x-test-role'];
    if (!role) {
      throw new UnauthorizedException();
    }
    req.user = { userId: ADMIN_ID, email: 'admin@example.com', role: role as Role };
    return true;
  },
};

describe('Admin providers endpoints', () => {
  let app: INestApplication;
  const airlineModel = { findOneAndUpdate: jest.fn(), exists: jest.fn() };
  const hotelModel = { findOneAndUpdate: jest.fn(), exists: jest.fn() };
  const flightModel = { find: jest.fn() };
  const hotelBookingModel = { distinct: jest.fn() };
  const flightBookings = { findConfirmedUserIdsForFlights: jest.fn() };
  const notifications = { create: jest.fn() };
  const audit = { log: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminProvidersController],
      providers: [
        AdminProvidersService,
        RolesGuard,
        { provide: getModelToken(Airline.name), useValue: airlineModel },
        { provide: getModelToken(Flight.name), useValue: flightModel },
        { provide: getModelToken(Hotel.name), useValue: hotelModel },
        { provide: getModelToken(HotelBooking.name), useValue: hotelBookingModel },
        { provide: FlightBookingsService, useValue: flightBookings },
        { provide: NotificationsService, useValue: notifications },
        { provide: AuditLogsService, useValue: audit },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(fakeJwtGuard)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    // Same options as main.ts
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.resetAllMocks();
    airlineModel.findOneAndUpdate.mockReturnValue(chain({ name: 'Sky Air' }));
    hotelModel.findOneAndUpdate.mockReturnValue(chain({ name: 'Grand Hotel' }));
    flightModel.find.mockReturnValue(chain([]));
    flightBookings.findConfirmedUserIdsForFlights.mockResolvedValue([]);
    hotelBookingModel.distinct.mockReturnValue({ exec: jest.fn().mockResolvedValue([]) });
    notifications.create.mockResolvedValue({});
    audit.log.mockResolvedValue(undefined);
  });

  const routes: Array<[string, string]> = [
    ['deactivate', `${base}/airline/${PROVIDER_ID}/deactivate`],
    ['reactivate', `${base}/hotel/${PROVIDER_ID}/reactivate`],
  ];

  describe('authorization', () => {
    it.each(routes)('%s: 401 without authentication', async (_n, url) => {
      await request(app.getHttpServer()).patch(url).expect(401);
      expect(airlineModel.findOneAndUpdate).not.toHaveBeenCalled();
      expect(hotelModel.findOneAndUpdate).not.toHaveBeenCalled();
    });

    describe.each([Role.USER, Role.AIRLINE_MOD, Role.HOTEL_MOD])('as %s', (role) => {
      it.each(routes)('%s: 403', async (_n, url) => {
        await request(app.getHttpServer()).patch(url).set('x-test-role', role).expect(403);
        expect(airlineModel.findOneAndUpdate).not.toHaveBeenCalled();
        expect(hotelModel.findOneAndUpdate).not.toHaveBeenCalled();
        expect(audit.log).not.toHaveBeenCalled();
      });
    });
  });

  describe('behavior', () => {
    it('200 deactivating an airline, audited as the authenticated admin', async () => {
      const res = await request(app.getHttpServer())
        .patch(`${base}/airline/${PROVIDER_ID}/deactivate`)
        .set('x-test-role', Role.ADMIN)
        .expect(200);

      expect(res.body).toMatchObject({
        providerType: 'airline',
        providerId: PROVIDER_ID,
        previousStatus: true,
        newStatus: false,
        notificationsSent: 0,
        notificationsFailed: 0,
      });
      expect(audit.log).toHaveBeenCalledWith(
        ADMIN_ID,
        'PROVIDER_DEACTIVATED',
        'Airline',
        PROVIDER_ID,
        expect.any(Object),
      );
    });

    it('200 reactivating a hotel', async () => {
      const res = await request(app.getHttpServer())
        .patch(`${base}/hotel/${PROVIDER_ID}/reactivate`)
        .set('x-test-role', Role.ADMIN)
        .expect(200);

      expect(res.body).toMatchObject({
        providerType: 'hotel',
        previousStatus: 'INACTIVE',
        newStatus: 'ACTIVE',
      });
      expect(notifications.create).not.toHaveBeenCalled();
    });

    it('400 for an unsupported provider type', async () => {
      await request(app.getHttpServer())
        .patch(`${base}/car/${PROVIDER_ID}/deactivate`)
        .set('x-test-role', Role.ADMIN)
        .expect(400);
      expect(audit.log).not.toHaveBeenCalled();
    });

    it('400 for an invalid id', async () => {
      await request(app.getHttpServer())
        .patch(`${base}/airline/not-an-id/deactivate`)
        .set('x-test-role', Role.ADMIN)
        .expect(400);
      expect(airlineModel.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('404 for a missing provider', async () => {
      airlineModel.findOneAndUpdate.mockReturnValue(chain(null));
      airlineModel.exists.mockResolvedValue(null);

      await request(app.getHttpServer())
        .patch(`${base}/airline/${PROVIDER_ID}/deactivate`)
        .set('x-test-role', Role.ADMIN)
        .expect(404);
      expect(audit.log).not.toHaveBeenCalled();
    });

    it('409 when the provider is already in the target state', async () => {
      hotelModel.findOneAndUpdate.mockReturnValue(chain(null));
      hotelModel.exists.mockResolvedValue({ _id: PROVIDER_ID });

      await request(app.getHttpServer())
        .patch(`${base}/hotel/${PROVIDER_ID}/deactivate`)
        .set('x-test-role', Role.ADMIN)
        .expect(409);
      expect(notifications.create).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    });
  });
});