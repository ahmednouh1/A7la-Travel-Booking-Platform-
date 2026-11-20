import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { ReportStatus } from '../../reports/schemas/report.schema';

const RESOLVED_STATUSES = [
  ReportStatus.DISMISSED,
  ReportStatus.ACTION_TAKEN,
];

export class UpdateAdminReportDto {
  @ApiProperty({
    enum: RESOLVED_STATUSES,
    example: ReportStatus.ACTION_TAKEN,
    description: 'Dismiss the report or take moderation action on its content',
  })
  @IsIn(RESOLVED_STATUSES)
  status: ReportStatus.DISMISSED | ReportStatus.ACTION_TAKEN;
}