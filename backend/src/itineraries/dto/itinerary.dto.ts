import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsMongoId, IsOptional, IsString, Length, Min } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination-query.dto';
import { LIMITS } from '../itineraries.constants';
import { CurrencyCode } from './currency-code.decorator';

export class CreateItineraryDto {
  @ApiProperty() @IsString() @Length(1, LIMITS.title) title: string;
  @ApiProperty() @IsString() @Length(1, LIMITS.short) country: string;
  @ApiProperty({ example: '2026-12-20' }) @IsDateString() startDate: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isPublic?: boolean;
}
export class UpdateItineraryDto extends PartialType(CreateItineraryDto) {}

export class CreateDayDto {
  @ApiProperty() @IsString() @Length(1, LIMITS.short) city: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(0, LIMITS.text) notes?: string;
  @ApiPropertyOptional({ description: '0-based position to insert at (default: the end)' })
  @IsOptional() @IsInt() @Min(0) position?: number;
}
export class UpdateDayDto extends PartialType(OmitType(CreateDayDto, ['position'] as const)) {}

export class ReorderDaysDto {
  @ApiProperty({ type: [String], description: 'Every day id, in the new order' })
  @IsArray() @ArrayMinSize(1) @IsMongoId({ each: true }) dayIds: string[];
}

export class SearchPublicDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() q?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() country?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() city?: string;
}

export class BudgetSummaryQueryDto {
  @CurrencyCode(false) currency?: string;
}

export class AttachBookingDto {
  @ApiProperty({ enum: ['flight', 'hotel'] })
  @IsEnum(['flight', 'hotel'])
  bookingType: 'flight' | 'hotel';

  @ApiProperty({ example: '507f1f77bcf86cd799439011' })
  @IsMongoId()
  bookingId: string;
}