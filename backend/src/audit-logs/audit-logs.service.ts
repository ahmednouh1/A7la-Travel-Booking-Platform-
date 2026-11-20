import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AuditLog, AuditLogDocument } from './schemas/audit-log.schema';
import { PaginationQueryDto } from '../common/pagination-query.dto';

@Injectable()
export class AuditLogsService {
  private readonly logger = new Logger(AuditLogsService.name);

  constructor(
    @InjectModel(AuditLog.name)
    private readonly auditLogModel: Model<AuditLogDocument>,
  ) {}

  async log(
  actorId: string,
  action: string,
  targetType: string,
  targetId?: string,
  details?: Record<string, unknown>,
): Promise<void> {
  try {
    await this.auditLogModel.create({
      actorId: new Types.ObjectId(actorId),
      action,
      targetType,
      targetId,
      details,
    });
  } catch (err) {
    this.logger.error(
      `Failed to write audit log: ${action}`,
      err instanceof Error ? err.stack : String(err),
    );
  }
}

  async findAll(query: PaginationQueryDto) {
    const { page, limit, sort } = query;
    const skip = (page - 1) * limit;

    const sortField = sort ? sort.replace(/^-/, '') : 'createdAt';
    const sortDir = sort ? (sort.startsWith('-') ? -1 : 1) : -1;

    const [items, total] = await Promise.all([
      this.auditLogModel
        .find()
        .sort({ [sortField]: sortDir })
        .skip(skip)
        .limit(limit)
        .lean(),
      this.auditLogModel.countDocuments(),
    ]);

    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }
}