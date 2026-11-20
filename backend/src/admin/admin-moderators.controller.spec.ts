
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
import type { AuthUser } from '../common/auth-user.interface';
import { Role } from '../common/role.enum';
import { RolesGuard } from '../common/roles.guard';
import { Airline } from '../flights/schemas/airline.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { User, UserStatus } from '../users/schemas/user.schema';
import { AdminModeratorsController } from './admin-moderators.controller';
import { AdminService } from './admin.service';

const ADMIN_ID = '507f1f77bcf86cd799439011';
const NEW_ID = '507f1f77bcf86cd799439012';
const PROVIDER_ID = '507f1f77bcf86cd799439033';
const URL = '/api/admin/moderators';

const validBody = (over: Record<string, unknown> = {}) => ({
  email: 'mod@example.com',
  password: 'Str0ng!Passw0rd',
  firstName: 'Jane',
  lastName: 'Doe',
  role: Role.AIRLINE_MOD,
  assignedProviderId: PROVIDER_ID,
  ...over,
});

const createdDoc = () => ({
  _id: new Types.ObjectId(NEW_ID),
  email: 'mod@example.com',
  passwordHash: 'SECRET_HASH',
  firstName: 'Jane',
  lastName: 'Doe',
  role: Role.AIRLINE_MOD,
  status: UserStatus.ACTIVE,
  assignedProviderId: new Types.ObjectId(PROVIDER_ID),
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

    req.user = {
      userId: ADMIN_ID,
      email: 'admin@example.com',
      role: role as Role,
    };

    return true;
  },
};

describe('POST /api/admin/moderators (ACC-13)', () => {
  let app: INestApplication;

  const userModel = {
    exists: jest.fn(),
    create: jest.fn(),
  };

  const airlineModel = {
    exists: jest.fn(),
  };

  const hotelModel = {
    exists: jest.fn(),
  };

  const audit = {
    log: jest.fn().mockResolvedValue(undefined),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminModeratorsController],
      providers: [
        AdminService,
        RolesGuard,
        { provide: getModelToken(User.name), useValue: userModel },
        { provide: getModelToken(Airline.name), useValue: airlineModel },
        { provide: getModelToken(Hotel.name), useValue: hotelModel },
        { provide: AuditLogsService, useValue: audit },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(fakeJwtGuard)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');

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

    userModel.exists.mockResolvedValue(null);
    userModel.create.mockResolvedValue(createdDoc());
    airlineModel.exists.mockResolvedValue({ _id: PROVIDER_ID });
    hotelModel.exists.mockResolvedValue({ _id: PROVIDER_ID });
  });

  const post = (role: Role | undefined, body: unknown) => {
    const req = request(app.getHttpServer()).post(URL);

    if (role) {
      req.set('x-test-role', role);
    }

    return req.send(body as object);
  };

  describe('authorization', () => {
    it('returns 401 without authentication', async () => {
      await post(undefined, validBody()).expect(401);
      expect(userModel.create).not.toHaveBeenCalled();
    });

    it.each([Role.USER, Role.AIRLINE_MOD, Role.HOTEL_MOD])(
      'returns 403 for %s',
      async (role) => {
        await post(role, validBody()).expect(403);
        expect(userModel.exists).not.toHaveBeenCalled();
        expect(userModel.create).not.toHaveBeenCalled();
        expect(audit.log).not.toHaveBeenCalled();
      },
    );
  });

  describe('success', () => {
    it('returns 201 with the public response and writes an audit entry', async () => {
      const res = await post(Role.ADMIN, validBody()).expect(201);

      expect(res.body).toEqual({
        id: NEW_ID,
        email: 'mod@example.com',
        firstName: 'Jane',
        lastName: 'Doe',
        role: Role.AIRLINE_MOD,
        status: UserStatus.ACTIVE,
        assignedProviderId: PROVIDER_ID,
      });

      expect(JSON.stringify(res.body)).not.toContain('passwordHash');
      expect(JSON.stringify(res.body)).not.toContain('SECRET_HASH');

      expect(audit.log).toHaveBeenCalledWith(
        ADMIN_ID,
        'MODERATOR_CREATED',
        'User',
        NEW_ID,
        {
          role: Role.AIRLINE_MOD,
          assignedProviderId: PROVIDER_ID,
        },
      );
    });

    it('returns 201 for HOTEL_MOD, using the Hotel collection only', async () => {
      await post(
        Role.ADMIN,
        validBody({ role: Role.HOTEL_MOD }),
      ).expect(201);

      expect(hotelModel.exists).toHaveBeenCalledTimes(1);
      expect(airlineModel.exists).not.toHaveBeenCalled();
    });
  });

  describe('validation (400)', () => {
    it.each([Role.USER, Role.ADMIN, 'SUPERUSER'])(
      'rejects role %s',
      async (role) => {
        await post(Role.ADMIN, validBody({ role })).expect(400);
        expect(userModel.create).not.toHaveBeenCalled();
      },
    );

    it('rejects an invalid assignedProviderId', async () => {
      await post(
        Role.ADMIN,
        validBody({ assignedProviderId: 'not-an-id' }),
      ).expect(400);

      expect(airlineModel.exists).not.toHaveBeenCalled();
    });

    it('rejects a missing assignedProviderId', async () => {
      const { assignedProviderId: _omit, ...body } = validBody();

      await post(Role.ADMIN, body).expect(400);
    });

    it('rejects an invalid email', async () => {
      await post(
        Role.ADMIN,
        validBody({ email: 'nope' }),
      ).expect(400);
    });

    it('rejects a weak password', async () => {
      await post(
        Role.ADMIN,
        validBody({ password: 'short' }),
      ).expect(400);

      expect(userModel.create).not.toHaveBeenCalled();
    });

    it.each(['firstName', 'lastName', 'password', 'email', 'role'])(
      'rejects a body missing %s',
      async (field) => {
        const body: Record<string, unknown> = validBody();
        delete body[field];

        await post(Role.ADMIN, body).expect(400);
      },
    );

    it('rejects unknown properties such as status', async () => {
      await post(
        Role.ADMIN,
        validBody({ status: UserStatus.SUSPENDED }),
      ).expect(400);

      expect(userModel.create).not.toHaveBeenCalled();
    });
  });

  describe('errors', () => {
    it('returns 404 when the provider does not exist', async () => {
      airlineModel.exists.mockResolvedValue(null);

      await post(Role.ADMIN, validBody()).expect(404);

      expect(userModel.create).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    });

    it('returns 409 when the email already exists', async () => {
      userModel.exists.mockResolvedValue({ _id: NEW_ID });

      await post(Role.ADMIN, validBody()).expect(409);

      expect(userModel.create).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    });

    it('returns 409 on a duplicate-key race (11000)', async () => {
      userModel.create.mockRejectedValue(
        Object.assign(new Error('dup'), { code: 11000 }),
      );

      await post(Role.ADMIN, validBody()).expect(409);

      expect(audit.log).not.toHaveBeenCalled();
    });
  });
});
