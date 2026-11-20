import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../common/role.enum';
import { User, UserStatus } from '../users/schemas/user.schema';
import { AdminService } from './admin.service';
import { Airline } from '../flights/schemas/airline.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';

const ADMIN_ID = '507f1f77bcf86cd799439011';
const TARGET_ID = '507f1f77bcf86cd799439012';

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

describe('AdminService.suspendAccount (ACC-15)', () => {
  let service: AdminService;
  const userModel = {
    findById: jest.fn(),
    findOneAndUpdate: jest.fn(),
  };
  const audit = { log: jest.fn().mockResolvedValue(undefined) };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        AdminService,
        { provide: getModelToken(User.name), useValue: userModel },
        { provide: getModelToken(Airline.name), useValue: {} },
        { provide: getModelToken(Hotel.name), useValue: {} },
        { provide: AuditLogsService, useValue: audit },
      ],
    }).compile();
    service = moduleRef.get(AdminService);
  });

  it('suspends an ACTIVE account and writes an audit log', async () => {
    const findQuery = chain(makeDoc());
    userModel.findById.mockReturnValue(findQuery);
    userModel.findOneAndUpdate.mockReturnValue(
      chain(makeDoc({ status: UserStatus.SUSPENDED })),
    );

    const res = await service.suspendAccount(ADMIN_ID, TARGET_ID);

    expect(findQuery.select).toHaveBeenCalledWith('-passwordHash');
    const [filter, update] = userModel.findOneAndUpdate.mock.calls[0];
    expect(String(filter._id)).toBe(TARGET_ID);
    expect(filter.status).toBe(UserStatus.ACTIVE);
    // Only status is written: role and password are untouched.
    expect(update).toEqual({ $set: { status: UserStatus.SUSPENDED } });
    expect(res.message).toBe('Account suspended');
    expect(res.previousStatus).toBe(UserStatus.ACTIVE);
    expect(res.account).toMatchObject({
      id: TARGET_ID,
      email: 'u@example.com',
      role: Role.USER,
      status: UserStatus.SUSPENDED,
    });
    expect(JSON.stringify(res)).not.toContain('passwordHash');
    expect(JSON.stringify(res)).not.toContain('SECRET_HASH');
    expect(audit.log).toHaveBeenCalledTimes(1);
    expect(audit.log).toHaveBeenCalledWith(
      ADMIN_ID,
      'ACCOUNT_SUSPENDED',
      'User',
      TARGET_ID,
      { previousStatus: UserStatus.ACTIVE, newStatus: UserStatus.SUSPENDED },
    );
  });

  it('accepts an uppercase ObjectId and normalizes it', async () => {
    userModel.findById.mockReturnValue(chain(makeDoc()));
    userModel.findOneAndUpdate.mockReturnValue(
      chain(makeDoc({ status: UserStatus.SUSPENDED })),
    );

    await service.suspendAccount(ADMIN_ID, TARGET_ID.toUpperCase());

    expect(userModel.findById).toHaveBeenCalledWith(TARGET_ID);
  });

  it.each(['not-an-id', '123', '507f1f77bcf86cd79943901z', ''])(
    'rejects invalid ObjectId "%s" without touching the database',
    async (badId) => {
      await expect(service.suspendAccount(ADMIN_ID, badId)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(userModel.findById).not.toHaveBeenCalled();
      expect(userModel.findOneAndUpdate).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    },
  );

  it('returns 404 for a nonexistent account', async () => {
    userModel.findById.mockReturnValue(chain(null));

    await expect(service.suspendAccount(ADMIN_ID, TARGET_ID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(userModel.findOneAndUpdate).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('prevents an admin suspending their own account', async () => {
    await expect(service.suspendAccount(ADMIN_ID, ADMIN_ID)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(userModel.findById).not.toHaveBeenCalled();
    expect(userModel.findOneAndUpdate).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it.each([UserStatus.SUSPENDED, UserStatus.DEACTIVATED])(
    'returns 409 when the account is %s',
    async (status) => {
      userModel.findById.mockReturnValue(chain(makeDoc({ status })));

      await expect(service.suspendAccount(ADMIN_ID, TARGET_ID)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(userModel.findOneAndUpdate).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    },
  );

  it('returns 409 and writes no audit entry when the status changed concurrently', async () => {
    userModel.findById.mockReturnValue(chain(makeDoc()));
    userModel.findOneAndUpdate.mockReturnValue(chain(null));

    await expect(service.suspendAccount(ADMIN_ID, TARGET_ID)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(audit.log).not.toHaveBeenCalled();
  });
});