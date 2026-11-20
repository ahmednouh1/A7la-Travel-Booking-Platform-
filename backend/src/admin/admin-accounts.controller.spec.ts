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
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthUser } from '../common/auth-user.interface';
import { Role } from '../common/role.enum';
import { RolesGuard } from '../common/roles.guard';
import { User, UserStatus } from '../users/schemas/user.schema';
import { AdminAccountsController } from './admin-accounts.controller';
import { AdminService } from './admin.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Airline } from '../flights/schemas/airline.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';

const ADMIN_ID = '507f1f77bcf86cd799439011';
const TARGET_ID = '507f1f77bcf86cd799439012';
const URL = '/api/admin/accounts';
const mockAuditLogsService = {
  log: jest.fn().mockResolvedValue(undefined),
};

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
  status: UserStatus.ACTIVE,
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

describe('GET /api/admin/accounts (ACC-14)', () => {
  let app: INestApplication;
  const userModel = {
    find: jest.fn(),
    countDocuments: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminAccountsController],
      providers: [
        AdminService,
        RolesGuard,
        { provide: getModelToken(User.name), useValue: userModel },
        { provide: getModelToken(Airline.name), useValue: {} },
        { provide: getModelToken(Hotel.name), useValue: {} },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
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
      await request(app.getHttpServer()).get(URL).expect(401);
      expect(userModel.find).not.toHaveBeenCalled();
    });

    it.each([Role.USER, Role.AIRLINE_MOD, Role.HOTEL_MOD])('403 for %s', async (role) => {
      await request(app.getHttpServer()).get(URL).set('x-test-role', role).expect(403);
      expect(userModel.find).not.toHaveBeenCalled();
      expect(userModel.countDocuments).not.toHaveBeenCalled();
    });

    it('200 for ADMIN', async () => {
      userModel.find.mockReturnValue(chain([]));
      userModel.countDocuments.mockReturnValue(chain(0));
      await request(app.getHttpServer()).get(URL).set('x-test-role', Role.ADMIN).expect(200);
    });
  });

  describe('listing', () => {
    it('returns the pagination structure without passwordHash', async () => {
      userModel.find.mockReturnValue(chain([doc()]));
      userModel.countDocuments.mockReturnValue(chain(11));

      const res = await request(app.getHttpServer())
        .get(`${URL}?page=2&limit=5`)
        .set('x-test-role', Role.ADMIN)
        .expect(200);

      expect(res.body).toMatchObject({ total: 11, page: 2, limit: 5, pages: 3 });
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].id).toBe(TARGET_ID);
      expect(JSON.stringify(res.body)).not.toContain('passwordHash');
      expect(JSON.stringify(res.body)).not.toContain('SECRET_HASH');
    });

    it('uses DTO defaults (page 1, limit 10) when no query is given', async () => {
      userModel.find.mockReturnValue(chain([]));
      userModel.countDocuments.mockReturnValue(chain(0));

      const res = await request(app.getHttpServer())
        .get(URL)
        .set('x-test-role', Role.ADMIN)
        .expect(200);

      expect(res.body).toMatchObject({ page: 1, limit: 10 });
    });

    it('accepts a supported sort', async () => {
      const q = chain([]);
      userModel.find.mockReturnValue(q);
      userModel.countDocuments.mockReturnValue(chain(0));

      await request(app.getHttpServer())
        .get(`${URL}?sort=-email`)
        .set('x-test-role', Role.ADMIN)
        .expect(200);

      expect(q.sort).toHaveBeenCalledWith({ email: -1, _id: -1 });
    });

    it('returns 400 for an unsupported sort field', async () => {
      await request(app.getHttpServer())
        .get(`${URL}?sort=passwordHash`)
        .set('x-test-role', Role.ADMIN)
        .expect(400);
      expect(userModel.find).not.toHaveBeenCalled();
    });

    it('returns 400 for limit above 100', async () => {
      await request(app.getHttpServer())
        .get(`${URL}?limit=1000`)
        .set('x-test-role', Role.ADMIN)
        .expect(400);
      expect(userModel.find).not.toHaveBeenCalled();
    });

    it('returns 400 for unsupported query parameters (no filters exist)', async () => {
      await request(app.getHttpServer())
        .get(`${URL}?role=ADMIN`)
        .set('x-test-role', Role.ADMIN)
        .expect(400);
      expect(userModel.find).not.toHaveBeenCalled();
    });
  });
});