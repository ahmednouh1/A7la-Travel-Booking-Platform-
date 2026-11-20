
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../common/role.enum';
import { Airline } from '../flights/schemas/airline.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { User, UserStatus } from '../users/schemas/user.schema';
import { AdminService } from './admin.service';
import { CreateModeratorDto } from './dto/create-moderator.dto';

const ADMIN_ID = '507f1f77bcf86cd799439011';
const NEW_ID = '507f1f77bcf86cd799439012';
const PROVIDER_ID = '507f1f77bcf86cd799439033';

const dto = (over: Partial<CreateModeratorDto> = {}): CreateModeratorDto => ({
  email: '  Mod@Example.COM ',
  password: 'Str0ng!Passw0rd',
  firstName: 'Jane',
  lastName: 'Doe',
  role: Role.AIRLINE_MOD,
  assignedProviderId: PROVIDER_ID,
  ...over,
});

const createdDoc = (over: Record<string, unknown> = {}) => ({
  _id: new Types.ObjectId(NEW_ID),
  email: 'mod@example.com',
  passwordHash: 'SECRET_HASH',
  firstName: 'Jane',
  lastName: 'Doe',
  role: Role.AIRLINE_MOD,
  status: UserStatus.ACTIVE,
  assignedProviderId: new Types.ObjectId(PROVIDER_ID),
  ...over,
});

describe('AdminService.createModerator (ACC-13)', () => {
  let service: AdminService;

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

  beforeEach(async () => {
    jest.clearAllMocks();

    userModel.exists.mockResolvedValue(null);
    userModel.create.mockResolvedValue(createdDoc());
    airlineModel.exists.mockResolvedValue({ _id: PROVIDER_ID });
    hotelModel.exists.mockResolvedValue({ _id: PROVIDER_ID });

    const moduleRef = await Test.createTestingModule({
      providers: [
        AdminService,
        { provide: getModelToken(User.name), useValue: userModel },
        { provide: getModelToken(Airline.name), useValue: airlineModel },
        { provide: getModelToken(Hotel.name), useValue: hotelModel },
        { provide: AuditLogsService, useValue: audit },
      ],
    }).compile();

    service = moduleRef.get(AdminService);
  });

  it('creates an AIRLINE_MOD, checking only the Airline collection', async () => {
    const res = await service.createModerator(ADMIN_ID, dto());

    expect(airlineModel.exists).toHaveBeenCalledTimes(1);
    expect(String(airlineModel.exists.mock.calls[0][0]._id)).toBe(PROVIDER_ID);
    expect(hotelModel.exists).not.toHaveBeenCalled();
    expect(userModel.create).toHaveBeenCalledTimes(1);

    expect(res).toEqual({
      id: NEW_ID,
      email: 'mod@example.com',
      firstName: 'Jane',
      lastName: 'Doe',
      role: Role.AIRLINE_MOD,
      status: UserStatus.ACTIVE,
      assignedProviderId: PROVIDER_ID,
    });
  });

  it('creates a HOTEL_MOD, checking only the Hotel collection', async () => {
    userModel.create.mockResolvedValue(
      createdDoc({ role: Role.HOTEL_MOD }),
    );

    const res = await service.createModerator(
      ADMIN_ID,
      dto({ role: Role.HOTEL_MOD }),
    );

    expect(hotelModel.exists).toHaveBeenCalledTimes(1);
    expect(airlineModel.exists).not.toHaveBeenCalled();
    expect(res.role).toBe(Role.HOTEL_MOD);
  });

  it('normalizes the email, stores ACTIVE status and provider ObjectId', async () => {
    await service.createModerator(ADMIN_ID, dto());

    expect(userModel.exists).toHaveBeenCalledWith({
      email: 'mod@example.com',
    });

    const arg = userModel.create.mock.calls[0][0];

    expect(arg.email).toBe('mod@example.com');
    expect(arg.status).toBe(UserStatus.ACTIVE);
    expect(arg.role).toBe(Role.AIRLINE_MOD);
    expect(String(arg.assignedProviderId)).toBe(PROVIDER_ID);
  });

  it('stores a bcrypt hash with cost 10, never the plaintext password', async () => {
    await service.createModerator(ADMIN_ID, dto());

    const arg = userModel.create.mock.calls[0][0];

    expect(arg.password).toBeUndefined();
    expect(arg.passwordHash).not.toBe('Str0ng!Passw0rd');
    expect(arg.passwordHash).toMatch(/^\$2[aby]\$10\$/);
    expect(
      await bcrypt.compare('Str0ng!Passw0rd', arg.passwordHash),
    ).toBe(true);
  });

  it('never returns passwordHash', async () => {
    const res = await service.createModerator(ADMIN_ID, dto());

    expect(JSON.stringify(res)).not.toContain('passwordHash');
    expect(JSON.stringify(res)).not.toContain('SECRET_HASH');
  });

  it('writes a MODERATOR_CREATED audit event with role and provider id', async () => {
    await service.createModerator(ADMIN_ID, dto());

    expect(audit.log).toHaveBeenCalledTimes(1);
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

  it('returns 404 when the airline does not exist', async () => {
    airlineModel.exists.mockResolvedValue(null);

    await expect(
      service.createModerator(ADMIN_ID, dto()),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(userModel.create).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('returns 404 when the hotel does not exist', async () => {
    hotelModel.exists.mockResolvedValue(null);

    await expect(
      service.createModerator(ADMIN_ID, dto({ role: Role.HOTEL_MOD })),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(userModel.create).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('does not accept an ID that exists only in the other provider collection', async () => {
    hotelModel.exists.mockResolvedValue({ _id: PROVIDER_ID });
    airlineModel.exists.mockResolvedValue(null);

    await expect(
      service.createModerator(ADMIN_ID, dto()),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it.each([Role.USER, Role.ADMIN, 'SUPERUSER'])(
    'rejects role %s with 400 before querying any provider model',
    async (role) => {
      await expect(
        service.createModerator(ADMIN_ID, dto({ role: role as never })),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(airlineModel.exists).not.toHaveBeenCalled();
      expect(hotelModel.exists).not.toHaveBeenCalled();
      expect(userModel.exists).not.toHaveBeenCalled();
      expect(userModel.create).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    },
  );

  it('returns 409 when the email already exists', async () => {
    userModel.exists.mockResolvedValue({ _id: NEW_ID });

    await expect(
      service.createModerator(ADMIN_ID, dto()),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(userModel.create).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('maps a duplicate-key error (11000) from create to 409', async () => {
    userModel.create.mockRejectedValue(
      Object.assign(new Error('dup'), { code: 11000 }),
    );

    await expect(
      service.createModerator(ADMIN_ID, dto()),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(audit.log).not.toHaveBeenCalled();
  });

  it('rethrows other database errors unchanged', async () => {
    const boom = new Error('db down');
    userModel.create.mockRejectedValue(boom);

    await expect(
      service.createModerator(ADMIN_ID, dto()),
    ).rejects.toBe(boom);

    expect(audit.log).not.toHaveBeenCalled();
  });
});
