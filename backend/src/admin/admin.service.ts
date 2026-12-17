import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, SortOrder, Types } from 'mongoose';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { Role } from '../common/role.enum';
import { User, UserStatus } from '../users/schemas/user.schema';
import {
  AccountStatusChangeResponseDto,
  AdminAccountDto,
  PaginatedAdminAccountsDto,
} from './dto/admin-account-response.dto';
import * as bcrypt from 'bcryptjs';
import { Airline } from '../flights/schemas/airline.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { AdminModeratorResponseDto } from './dto/admin-moderator-response.dto';
import { CreateModeratorDto } from './dto/create-moderator.dto';

interface LeanAccount {
  _id: Types.ObjectId;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  status: UserStatus;
  assignedProviderId?: Types.ObjectId | string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const EXCLUDE_PASSWORD = '-passwordHash';

// IMPLEMENTATION CHOICE: sort syntax and whitelist are not specified in the prompt or the PDF.
const SORTABLE_FIELDS: readonly string[] = [
  'createdAt',
  'updatedAt',
  'email',
  'firstName',
  'lastName',
  'role',
  'status',
];

const BCRYPT_ROUNDS = 10;

const isDuplicateKeyError = (err: unknown): boolean =>
  typeof err === 'object' &&
  err !== null &&
  (err as { code?: number }).code === 11000;

@Injectable()
export class AdminService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(Airline.name) private readonly airlineModel: Model<Airline>,
    @InjectModel(Hotel.name) private readonly hotelModel: Model<Hotel>,
    private readonly auditLogs: AuditLogsService,
) {}

  // ---- ACC-14 ----

  async listAccounts(query: PaginationQueryDto): Promise<PaginatedAdminAccountsDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const sort = this.parseSort(query.sort);

    const [docs, total] = await Promise.all([
      this.userModel
        .find()
        .select(EXCLUDE_PASSWORD)
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.userModel.countDocuments().exec(),
    ]);

    // Response shape follows the pagination convention stated in the Batch 1 prompt (section 2).
    return {
      items: (docs as unknown as LeanAccount[]).map((d) => this.toDto(d)),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  // ---- ACC-15 ----

  async suspendAccount(
    actorId: string,
    rawId: string,
  ): Promise<AccountStatusChangeResponseDto> {
    const id = this.normalizeId(rawId);

    // IMPLEMENTATION CHOICE (optional): block self-suspension to avoid admin lockout.
    if (id === actorId.toLowerCase()) {
      throw new BadRequestException('Administrators cannot suspend their own account');
    }

    const current = await this.findAccountOrThrow(id);

    // IMPLEMENTATION CHOICE (optional): reject a no-op transition.
    if (current.status === UserStatus.SUSPENDED) {
      throw new ConflictException('Account is already suspended');
    }
    // IMPLEMENTATION CHOICE (recommended): the DEACTIVATED business rule is still open, so
    // DEACTIVATED accounts are not moved into the suspend/reactivate cycle.
    if (current.status === UserStatus.DEACTIVATED) {
      throw new ConflictException('Deactivated accounts cannot be suspended');
    }

    return this.transition(
      actorId,
      id,
      current.status,
      UserStatus.SUSPENDED,
      'ACCOUNT_SUSPENDED', // IMPLEMENTATION CHOICE: confirm against the AuditLog schema
      'Account suspended',
    );
  }

    // ---- ACC-16 ----

  async reactivateAccount(
    actorId: string,
    rawId: string,
  ): Promise<AccountStatusChangeResponseDto> {
    const id = this.normalizeId(rawId);
    const current = await this.findAccountOrThrow(id);

    if (current.status === UserStatus.ACTIVE) {
      throw new ConflictException('Account is already active');
    }
    // DEACTIVATED is not treated as a reversible suspension; only SUSPENDED is reactivated.
    if (current.status === UserStatus.DEACTIVATED) {
      throw new ConflictException(
        'Deactivated accounts cannot be reactivated through this endpoint',
      );
    }

    return this.transition(
      actorId,
      id,
      current.status,
      UserStatus.ACTIVE,
      'ACCOUNT_REACTIVATED',
      'Account reactivated',
    );
  }


  // ---- ACC-13 ----

  async createModerator(
    actorId: string,
    dto: CreateModeratorDto,
  ): Promise<AdminModeratorResponseDto> {
    // Defense in depth: never rely only on DTO validation.
    if (dto.role !== Role.AIRLINE_MOD && dto.role !== Role.HOTEL_MOD) {
      throw new BadRequestException('Role must be AIRLINE_MOD or HOTEL_MOD');
    }

    const providerId = new Types.ObjectId(dto.assignedProviderId);

    // Verify the provider in the collection matching the moderator role.
    if (dto.role === Role.AIRLINE_MOD) {
      if (!(await this.airlineModel.exists({ _id: providerId }))) {
        throw new NotFoundException('Airline not found');
      }
    } else {
      if (!(await this.hotelModel.exists({ _id: providerId }))) {
        throw new NotFoundException('Hotel not found');
      }
    }

    const email = dto.email.trim().toLowerCase();

    if (await this.userModel.exists({ email })) {
      throw new ConflictException('Email already in use');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    let created;

    try {
      created = await this.userModel.create({
        email,
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
        role: dto.role,
        status: UserStatus.ACTIVE,
        assignedProviderId: providerId,
        mustChangePassword: true, // ACC-13: the moderator picks their own password at first login
      });
    } catch (err: unknown) {
      if (isDuplicateKeyError(err)) {
        throw new ConflictException('Email already in use');
      }
      throw err;
    }

    const id = String(created._id);

    // Best-effort audit logging.
    await this.auditLogs.log(
      actorId,
      'MODERATOR_CREATED',
      'User',
      id,
      {
        role: dto.role,
        assignedProviderId: dto.assignedProviderId,
      },
    );

    // Explicit response mapping prevents passwordHash from leaking.
    return {
      id,
      email: created.email,
      firstName: created.firstName,
      lastName: created.lastName,
      role: created.role,
      status: created.status,
      assignedProviderId: String(created.assignedProviderId),
    };
  }

  // ---- helpers ----

  private normalizeId(id: string): string {
    if (!OBJECT_ID_REGEX.test(id)) {
      throw new BadRequestException('Invalid account id');
    }
    return id.toLowerCase();
  }

  private async findAccountOrThrow(id: string): Promise<LeanAccount> {
    const doc = await this.userModel
      .findById(id)
      .select(EXCLUDE_PASSWORD)
      .lean()
      .exec();
    if (!doc) {
      throw new NotFoundException('Account not found');
    }
    return doc as unknown as LeanAccount;
  }

  private async transition(
    actorId: string,
    id: string,
    from: UserStatus,
    to: UserStatus,
    auditAction: string,
    message: string,
  ): Promise<AccountStatusChangeResponseDto> {
    // Conditional update: matches only if the status is still what we read.
    // Only `status` is written; role and password are never touched.
    const updated = await this.userModel
      .findOneAndUpdate(
        { _id: new Types.ObjectId(id), status: from },
        { $set: { status: to } },
        { new: true },
      )
      .select(EXCLUDE_PASSWORD)
      .lean()
      .exec();

    if (!updated) {
      throw new ConflictException('Account status changed concurrently; please retry');
    }

    // Best-effort: AuditLogsService.log() swallows its own errors, so a failed audit
    // write does not fail this request.
    await this.auditLogs.log(actorId, auditAction, 'User', id, {
      previousStatus: from,
      newStatus: to,
    });

    return {
      message,
      previousStatus: from,
      account: this.toDto(updated as unknown as LeanAccount),
    };
  }

  private parseSort(sort?: string): Record<string, SortOrder> {
    if (!sort) {
      return { createdAt: -1, _id: -1 };
    }
    let field = sort.trim();
    let dir: SortOrder = 1;

    if (field.startsWith('-')) {
      dir = -1;
      field = field.slice(1);
    } else if (field.includes(':')) {
      const parts = field.split(':');
      if (parts.length !== 2) {
        throw new BadRequestException('Invalid sort format');
      }
      field = parts[0];
      const direction = parts[1].toLowerCase();
      if (direction === 'desc') {
        dir = -1;
      } else if (direction !== 'asc') {
        throw new BadRequestException('Sort direction must be asc or desc');
      }
    }

    if (!SORTABLE_FIELDS.includes(field)) {
      throw new BadRequestException(
        `Unsupported sort field. Allowed: ${SORTABLE_FIELDS.join(', ')}`,
      );
    }
    return { [field]: dir, _id: dir };
  }

  /** Explicit whitelist mapping: nothing else (e.g. passwordHash) can leak. */
  private toDto(a: LeanAccount): AdminAccountDto {
    return {
      id: String(a._id),
      email: a.email,
      firstName: a.firstName,
      lastName: a.lastName,
      role: a.role,
      status: a.status,
      assignedProviderId: a.assignedProviderId ? String(a.assignedProviderId) : null,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
    };
  }
}