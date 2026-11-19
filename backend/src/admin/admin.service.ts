import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, SortOrder, Types } from 'mongoose';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { Role } from '../common/role.enum';
import { User, UserStatus } from '../users/schemas/user.schema';
import {
  AdminAccountDto,
  PaginatedAdminAccountsDto,
} from './dto/admin-account-response.dto';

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

@Injectable()
export class AdminService {
  constructor(@InjectModel(User.name) private readonly userModel: Model<User>) {}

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

  // ---- helpers ----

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