import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import { CreateReportDto } from './dto/create-report.dto';
import { Report, ReportDocument, ReportTargetType } from './schemas/report.schema';

// Model names registered by each module (Blog: Post/Comment, Kero: Review, Ahmed: Itinerary)
const TARGET_MODELS: Record<ReportTargetType, string> = {
  POST: 'Post',
  COMMENT: 'Comment',
  REVIEW: 'Review',
  ITINERARY: 'Itinerary',
};

@Injectable()
export class ReportsService {
  constructor(
    @InjectModel(Report.name) private readonly reportModel: Model<ReportDocument>,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  // GEN-09: report content with a reason, at most once per item
  async create(reporterId: string, dto: CreateReportDto) {
    await this.ensureTargetExists(dto.targetType, dto.targetId);

    try {
      const report = await this.reportModel.create({
        reporterId: new Types.ObjectId(reporterId),
        targetType: dto.targetType,
        targetId: new Types.ObjectId(dto.targetId),
        reason: dto.reason,
      });
      return report.toObject();
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        throw new ConflictException('You have already reported this item (GEN-09)');
      }
      throw err;
    }
  }

  // Look the target up through the shared connection, so this module doesn't import Blog, Reviews or Itineraries
  private async ensureTargetExists(type: ReportTargetType, id: string) {
    const model = this.connection.models[TARGET_MODELS[type]];
    const exists = model ? await model.exists({ _id: id }) : null;
    if (!exists) {
      throw new NotFoundException(`${type.toLowerCase()} not found`);
    }
  }
}