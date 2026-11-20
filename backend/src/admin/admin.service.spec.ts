import { BadRequestException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { Role } from '../common/role.enum';
import { User, UserStatus } from '../users/schemas/user.schema';
import { AdminService } from './admin.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Airline } from '../flights/schemas/airline.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';

const TARGET_ID = '507f1f77bcf86cd799439012';
const mockAuditLogsService = {
  log: jest.fn().mockResolvedValue(undefined),
};

type QueryMock = Record<string, jest.Mock>;

/** Chainable Mongoose query mock: builder methods return the same object, exec() resolves. */
const chain = (result: unknown): QueryMock => {
  const c: QueryMock = {};
  for (const m of ['select', 'sort', 'skip', 'limit', 'lean']) {
    c[m] = jest.fn().mockReturnValue(c);
  }
  c.exec = jest.fn().mockResolvedValue(result);
  return c;
};

const makeDoc = (over: Record<string, unknown> = {}) => ({
  _id: new Types.ObjectId(TARGET_ID),
  email: 'u@example.com',
  firstName: 'U',
  lastName: 'Ser',
  role: Role.USER,
  status: UserStatus.ACTIVE,
  passwordHash: 'SECRET_HASH', // deliberately present: the service must not pass it through
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-02'),
  ...over,
});

const pq = (o: Record<string, unknown>) => o as unknown as PaginationQueryDto;

describe('AdminService.listAccounts', () => {
  let service: AdminService;
  const userModel = {
    find: jest.fn(),
    countDocuments: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        AdminService,
        { provide: getModelToken(User.name), useValue: userModel },
        { provide: getModelToken(Airline.name), useValue: {} },
        { provide: getModelToken(Hotel.name), useValue: {} },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        ],
    }).compile();
    service = moduleRef.get(AdminService);
  });

  it('paginates, maps fields and never exposes passwordHash', async () => {
    const q = chain([makeDoc(), makeDoc({ email: 'b@example.com' })]);
    userModel.find.mockReturnValue(q);
    userModel.countDocuments.mockReturnValue(chain(12));

    const res = await service.listAccounts(pq({ page: 2, limit: 5 }));

    expect(q.skip).toHaveBeenCalledWith(5);
    expect(q.limit).toHaveBeenCalledWith(5);
    expect(q.select).toHaveBeenCalledWith('-passwordHash');
    expect(res).toMatchObject({ total: 12, page: 2, limit: 5, pages: 3 });
    expect(res.items).toHaveLength(2);
    expect(res.items[0]).toMatchObject({
      id: TARGET_ID,
      email: 'u@example.com',
      firstName: 'U',
      lastName: 'Ser',
      role: Role.USER,
      status: UserStatus.ACTIVE,
      assignedProviderId: null,
    });
    expect(res.items[0].createdAt).toEqual(new Date('2026-01-01'));
    expect(res.items[0].updatedAt).toEqual(new Date('2026-01-02'));
    expect(JSON.stringify(res)).not.toContain('passwordHash');
    expect(JSON.stringify(res)).not.toContain('SECRET_HASH');
  });

  it('stringifies assignedProviderId when present', async () => {
    const providerId = new Types.ObjectId('507f1f77bcf86cd799439033');
    userModel.find.mockReturnValue(chain([makeDoc({ assignedProviderId: providerId })]));
    userModel.countDocuments.mockReturnValue(chain(1));

    const res = await service.listAccounts(pq({ page: 1, limit: 10 }));

    expect(res.items[0].assignedProviderId).toBe('507f1f77bcf86cd799439033');
  });

  it('returns an empty page with pages = 0 when there are no accounts', async () => {
    userModel.find.mockReturnValue(chain([]));
    userModel.countDocuments.mockReturnValue(chain(0));

    const res = await service.listAccounts(pq({ page: 1, limit: 10 }));

    expect(res).toEqual({ items: [], total: 0, page: 1, limit: 10, pages: 0 });
  });

  it('falls back to page 1 / limit 10 when the DTO fields are undefined', async () => {
    const q = chain([]);
    userModel.find.mockReturnValue(q);
    userModel.countDocuments.mockReturnValue(chain(0));

    const res = await service.listAccounts(pq({}));

    expect(res).toMatchObject({ page: 1, limit: 10 });
    expect(q.skip).toHaveBeenCalledWith(0);
    expect(q.limit).toHaveBeenCalledWith(10);
  });

  it('applies the default sort (newest first)', async () => {
    const q = chain([]);
    userModel.find.mockReturnValue(q);
    userModel.countDocuments.mockReturnValue(chain(0));

    await service.listAccounts(pq({ page: 1, limit: 10 }));

    expect(q.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
  });

  it.each([
    ['-email', { email: -1, _id: -1 }],
    ['email:asc', { email: 1, _id: 1 }],
    ['email:DESC', { email: -1, _id: -1 }],
    ['status', { status: 1, _id: 1 }],
  ])('parses sort "%s"', async (sort, expected) => {
    const q = chain([]);
    userModel.find.mockReturnValue(q);
    userModel.countDocuments.mockReturnValue(chain(0));

    await service.listAccounts(pq({ page: 1, limit: 10, sort }));

    expect(q.sort).toHaveBeenCalledWith(expected);
  });

  it.each(['passwordHash', '-passwordHash', 'email:sideways', 'email:asc:extra'])(
    'rejects invalid sort "%s"',
    async (sort) => {
      await expect(
        service.listAccounts(pq({ page: 1, limit: 10, sort })),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(userModel.find).not.toHaveBeenCalled();
    },
  );
});