import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { BlogModerationService } from '../blog/blog-moderation.service';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import {
  Report,
  ReportDocument,
  ReportStatus,
  ReportTargetType,
} from '../reports/schemas/report.schema';
import { UpdateAdminReportDto } from './dto/update-admin-report.dto';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

@Injectable()
export class AdminReportsService {
  constructor(
    @InjectModel(Report.name)
    private readonly reportModel: Model<ReportDocument>,
    private readonly blogModeration: BlogModerationService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async listReports(query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const direction = this.parseSort(query.sort);

    const [items, total] = await Promise.all([
      this.reportModel
        .find()
        .sort({ createdAt: direction, _id: direction })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.reportModel.countDocuments().exec(),
    ]);

    return {
      items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  async updateReport(
    actorId: string,
    rawId: string,
    dto: UpdateAdminReportDto,
  ) {
    const id = this.normalizeId(rawId);

    const report = await this.reportModel
      .findById(id)
      .lean()
      .exec();

    if (!report) {
      throw new NotFoundException('Report not found');
    }

    if (report.status !== ReportStatus.OPEN) {
      throw new ConflictException('Report has already been reviewed');
    }

    if (
      dto.status === ReportStatus.ACTION_TAKEN &&
      ![ReportTargetType.POST, ReportTargetType.COMMENT].includes(
        report.targetType,
      )
    ) {
      throw new BadRequestException(
        'Action taken by hiding content currently supports POST and COMMENT reports only',
      );
    }

    // Claim the report before performing moderation.
    const updated = await this.reportModel
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(id),
          status: ReportStatus.OPEN,
        },
        {
          $set: { status: dto.status },
        },
        {
          new: true,
          runValidators: true,
        },
      )
      .lean()
      .exec();

    if (!updated) {
      throw new ConflictException(
        'Report was already reviewed by another administrator',
      );
    }

    // Hide reported content when action is taken.
    // If moderation fails, restore the report to OPEN.
    if (dto.status === ReportStatus.ACTION_TAKEN) {
      try {
        await this.blogModeration.setHidden(
          report.targetType,
          String(report.targetId),
          true,
        );
      } catch (error) {
        await this.reportModel
          .updateOne(
            {
              _id: new Types.ObjectId(id),
              status: ReportStatus.ACTION_TAKEN,
            },
            { $set: { status: ReportStatus.OPEN } },
          )
          .exec();

        throw error;
      }
    }

    await this.auditLogs.log(
      actorId,
      dto.status === ReportStatus.DISMISSED
        ? 'REPORT_DISMISSED'
        : 'REPORT_ACTION_TAKEN',
      'Report',
      id,
      {
        targetType: report.targetType,
        targetId: String(report.targetId),
        status: dto.status,
      },
    );

    return {
      message:
        dto.status === ReportStatus.DISMISSED
          ? 'Report dismissed successfully'
          : 'Report reviewed and content hidden successfully',
      report: updated,
    };
  }

  async deleteContent(
    actorId: string,
    rawType: string,
    rawId: string,
  ) {
    const type = this.parseContentType(rawType);
    const id = this.normalizeId(rawId);

    await this.blogModeration.deleteContent(type, id);

    await this.auditLogs.log(
      actorId,
      'CONTENT_DELETED',
      type,
      id,
      { contentType: type },
    );

    return {
      message: `${type} deleted successfully`,
      type,
      id,
    };
  }

  private parseSort(sort?: string): 1 | -1 {
    if (!sort) return -1;

    let field = sort.trim();
    let direction: 1 | -1 = 1;

    if (field.startsWith('-')) {
      direction = -1;
      field = field.slice(1);
    } else if (field.includes(':')) {
      const parts = field.split(':');

      if (parts.length !== 2) {
        throw new BadRequestException('Invalid sort format');
      }

      field = parts[0];

      if (parts[1].toLowerCase() === 'desc') {
        direction = -1;
      } else if (parts[1].toLowerCase() !== 'asc') {
        throw new BadRequestException(
          'Sort direction must be asc or desc',
        );
      }
    }

    if (field !== 'createdAt') {
      throw new BadRequestException(
        'Reports can only be sorted by createdAt',
      );
    }

    return direction;
  }

  private parseContentType(type: string): 'POST' | 'COMMENT' {
    if (type !== 'POST' && type !== 'COMMENT') {
      throw new BadRequestException(
        'Content type must be POST or COMMENT',
      );
    }

    return type;
  }

  private normalizeId(id: string): string {
    if (!OBJECT_ID_REGEX.test(id)) {
      throw new BadRequestException('Invalid MongoDB ObjectId');
    }

    return id.toLowerCase();
  }
}