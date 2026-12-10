import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsInt, IsMongoId, IsOptional, IsString, Length, Min } from 'class-validator';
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

export class SearchFlightsDto {
  @ApiProperty({ example: 'CAI', description: 'Departure airport IATA code' })
  @IsString()
  from: string;

  @ApiProperty({ example: 'LXR', description: 'Arrival airport IATA code' })
  @IsString()
  to: string;

  @ApiProperty({ example: '2026-12-20' })
  @IsDateString()
  departureDate: string;

  @ApiPropertyOptional({ example: '2026-12-27' })
  @IsOptional()
  @IsDateString()
  returnDate?: string;

  @ApiPropertyOptional({ enum: ['one-way', 'round-trip'], default: 'one-way' })
  @IsOptional()
  @IsIn(['one-way', 'round-trip'])
  tripType?: 'one-way' | 'round-trip';

  @ApiPropertyOptional({ enum: ['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST'] })
  @IsOptional()
  @IsString()
  cabin?: string;

  @ApiPropertyOptional({ example: '1', default: '1' })
  @IsOptional()
  @IsString()
  adults?: string;

  @ApiPropertyOptional({ example: '0', default: '0' })
  @IsOptional()
  @IsString()
  children?: string;

  @ApiPropertyOptional({ example: '0', default: '0' })
  @IsOptional()
  @IsString()
  infants?: string;

  @ApiPropertyOptional({ example: '100' })
  @IsOptional()
  @IsString()
  minPrice?: string;

  @ApiPropertyOptional({ example: '1000' })
  @IsOptional()
  @IsString()
  maxPrice?: string;

  @ApiPropertyOptional({ enum: ['departureAt', 'price'], default: 'departureAt' })
  @IsOptional()
  @IsString()
  sort?: string;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'asc' })
  @IsOptional()
  @IsString()
  order?: string;

  @ApiPropertyOptional({ example: '1', default: '1' })
  @IsOptional()
  @IsString()
  page?: string;

  @ApiPropertyOptional({ example: '10', default: '10' })
  @IsOptional()
  @IsString()
  limit?: string;
}

export class AttachBookingDto {
  @ApiProperty({ enum: ['flight', 'hotel'] })
  @IsEnum(['flight', 'hotel'])
  bookingType: 'flight' | 'hotel';

  @ApiProperty({ example: '507f1f77bcf86cd799439011' })
  @IsMongoId()
  bookingId: string;

  @ApiProperty({ example: '507f1f77bcf86cd799439012' })
  @IsMongoId()
  dayId: string;
}