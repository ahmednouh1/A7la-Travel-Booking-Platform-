
import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Role } from '../common/role.enum';
import { RolesGuard } from '../common/roles.guard';
import { AdminAuditLogsController } from './admin-audit-logs.controller';

const URL = '/api/admin/audit-logs';

const sampleResponse = {
  items: [
    {
      _id: '507f1f77bcf86cd799439011',
      actorId: '507f1f77bcf86cd799439012',
      action: 'ACCOUNT_SUSPENDED',
      targetType: 'User',
      targetId: '507f1f77bcf86cd799439013',
      details: { previousStatus: 'ACTIVE', newStatus: 'SUSPENDED' },
      createdAt: new Date('2026-11-20T08:00:00.000Z').toISOString(),
    },
  ],
  total: 1,
  page: 1,
  limit: 10,
  pages: 1,
};

interface TestRequest {
  headers: Record<string, string | undefined>;
  user?: {
    userId: string;
    email: string;
    role: Role;
  };
}

/** Stand-in for JwtAuthGuard: no header => 401, otherwise sets req.user. */
const fakeJwtGuard: CanActivate = {
  canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<TestRequest>();
    const role = req.headers['x-test-role'];

    if (!role) {
      throw new UnauthorizedException();
    }

    req.user = {
      userId: '507f1f77bcf86cd799439099',
      email: 'admin@example.com',
      role: role as Role,
    };

    return true;
  },
};

describe('GET /api/admin/audit-logs (GEN-07)', () => {
  let app: INestApplication;

  const auditLogs = {
    findAll: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminAuditLogsController],
      providers: [
        RolesGuard,
        { provide: AuditLogsService, useValue: auditLogs },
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
    auditLogs.findAll.mockResolvedValue(sampleResponse);
  });

  const get = (role?: Role) => {
    const req = request(app.getHttpServer()).get(URL);

    if (role) {
      req.set('x-test-role', role);
    }

    return req;
  };

  it('returns 401 without authentication', async () => {
    await get().expect(401);
    expect(auditLogs.findAll).not.toHaveBeenCalled();
  });

  it.each([
    Role.USER,
    Role.AIRLINE_MOD,
    Role.HOTEL_MOD,
  ])('returns 403 for non-admin role %s', async (role) => {
    await get(role).expect(403);
    expect(auditLogs.findAll).not.toHaveBeenCalled();
  });

  it('allows an administrator to retrieve audit logs', async () => {
    const response = await get(Role.ADMIN).expect(200);

    expect(response.body).toEqual(sampleResponse);
    expect(auditLogs.findAll).toHaveBeenCalledTimes(1);
  });

  it('passes pagination and sorting parameters to the service', async () => {
    await get(Role.ADMIN)
      .query({ page: 2, limit: 5, sort: '-createdAt' })
      .expect(200);

    expect(auditLogs.findAll).toHaveBeenCalledWith(
      expect.objectContaining({
        page: 2,
        limit: 5,
        sort: '-createdAt',
      }),
    );
  });

  it('uses default pagination when no query parameters are supplied', async () => {
    await get(Role.ADMIN).expect(200);

    expect(auditLogs.findAll).toHaveBeenCalledWith(
      expect.objectContaining({
        page: 1,
        limit: 10,
      }),
    );
  });

  it('rejects invalid pagination parameters', async () => {
    await get(Role.ADMIN)
      .query({ page: 'invalid' })
      .expect(400);

    expect(auditLogs.findAll).not.toHaveBeenCalled();
  });

  it('rejects unknown query parameters', async () => {
    await get(Role.ADMIN)
      .query({ unexpected: 'value' })
      .expect(400);

    expect(auditLogs.findAll).not.toHaveBeenCalled();
  });
});
