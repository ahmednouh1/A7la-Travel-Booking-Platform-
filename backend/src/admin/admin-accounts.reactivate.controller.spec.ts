import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import request from 'supertest';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthUser } from '../common/auth-user.interface';
import { Role } from '../common/role.enum';
import { RolesGuard } from '../common/roles.guard';
import { User, UserStatus } from '../users/schemas/user.schema';
import { AdminAccountsController } from './admin-accounts.controller';
import { AdminService } from './admin.service';
import { Airline } from '../flights/schemas/airline.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';

const ADMIN_ID = '507f1f77bcf86cd799439011';
const TARGET_ID = '507f1f77bcf86cd799439012';
const MISSING_ID = '507f1f77bcf86cd799439099';
const reactivateUrl = (id: string) => `/api/admin/accounts/${id}/reactivate`;

type QueryMock = Record<string, jest.Mock>;

const chain = (result: unknown): QueryMock => {
  const c: QueryMock = {};
  for (const m of ['select', 'sort', 'skip', 'limit', 'lean']) {
    c[m] = jest.fn().mockReturnValue(c);
  }
  c.exec = jest.fn().mockResolvedValue(result);
  return c;
};

const doc = (over: Record<string, unknown> = {}) => ({
  _id: new Types.ObjectId(TARGET_ID),
  email: 'u@example.com',
  firstName: 'U',
  lastName: 'Ser',
  role: Role.USER,
  status: UserStatus.SUSPENDED,
  passwordHash: 'SECRET_HASH',
  ...over,
});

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

describe('PATCH /api/admin/accounts/:id/reactivate (ACC-16)', () => {
  let app: INestApplication;
  const userModel = {
    find: jest.fn(),
    countDocuments: jest.fn(),
    findById: jest.fn(),
    findOneAndUpdate: jest.fn(),
  };
  const audit = { log: jest.fn().mockResolvedValue(undefined) };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminAccountsController],
      providers: [
        AdminService,
        RolesGuard,
        { provide: getModelToken(User.name), useValue: userModel },
        { provide: getModelToken(Airline.name), useValue: {} },
        { provide: getModelToken(Hotel.name), useValue: {} },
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
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('authorization', () => {
    it('401 without authentication', async () => {
      await request(app.getHttpServer()).patch(reactivateUrl(TARGET_ID)).expect(401);
      expect(userModel.findById).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    });

    it.each([Role.USER, Role.AIRLINE_MOD, Role.HOTEL_MOD])('403 for %s', async (role) => {
      await request(app.getHttpServer())
        .patch(reactivateUrl(TARGET_ID))
        .set('x-test-role', role)
        .expect(403);
      expect(userModel.findById).not.toHaveBeenCalled();
      expect(userModel.findOneAndUpdate).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    });
  });

  describe('behavior', () => {
    it('reactivates a suspended account, hides passwordHash and audits as the admin', async () => {
      userModel.findById.mockReturnValue(chain(doc()));
      userModel.findOneAndUpdate.mockReturnValue(chain(doc({ status: UserStatus.ACTIVE })));

      const res = await request(app.getHttpServer())
        .patch(reactivateUrl(TARGET_ID))
        .set('x-test-role', Role.ADMIN)
        .expect(200);

      expect(res.body).toMatchObject({
        message: 'Account reactivated',
        previousStatus: UserStatus.SUSPENDED,
        account: { id: TARGET_ID, role: Role.USER, status: UserStatus.ACTIVE },
      });
      expect(JSON.stringify(res.body)).not.toContain('passwordHash');
      expect(JSON.stringify(res.body)).not.toContain('SECRET_HASH');
      expect(audit.log).toHaveBeenCalledTimes(1);
      expect(audit.log).toHaveBeenCalledWith(
        ADMIN_ID,
        'ACCOUNT_REACTIVATED',
        'User',
        TARGET_ID,
        { previousStatus: UserStatus.SUSPENDED, newStatus: UserStatus.ACTIVE },
      );
    });

    it('400 for an invalid ObjectId', async () => {
      await request(app.getHttpServer())
        .patch(reactivateUrl('not-an-id'))
        .set('x-test-role', Role.ADMIN)
        .expect(400);
      expect(userModel.findById).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    });

    it('404 for a nonexistent account', async () => {
      userModel.findById.mockReturnValue(chain(null));

      await request(app.getHttpServer())
        .patch(reactivateUrl(MISSING_ID))
        .set('x-test-role', Role.ADMIN)
        .expect(404);
      expect(audit.log).not.toHaveBeenCalled();
    });

    it.each([UserStatus.ACTIVE, UserStatus.DEACTIVATED])(
      '409 when the account is %s',
      async (status) => {
        userModel.findById.mockReturnValue(chain(doc({ status })));

        await request(app.getHttpServer())
          .patch(reactivateUrl(TARGET_ID))
          .set('x-test-role', Role.ADMIN)
          .expect(409);
        expect(userModel.findOneAndUpdate).not.toHaveBeenCalled();
        expect(audit.log).not.toHaveBeenCalled();
      },
    );

    it('409 and no audit entry when the status changed concurrently', async () => {
      userModel.findById.mockReturnValue(chain(doc()));
      userModel.findOneAndUpdate.mockReturnValue(chain(null));

      await request(app.getHttpServer())
        .patch(reactivateUrl(TARGET_ID))
        .set('x-test-role', Role.ADMIN)
        .expect(409);
      expect(audit.log).not.toHaveBeenCalled();
    });
  });
});