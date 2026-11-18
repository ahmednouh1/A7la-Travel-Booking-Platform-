import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, Length, Matches, Min } from 'class-validator';
import { BudgetCategory, LIMITS, TransportMode } from '../itineraries.constants';
import { CurrencyCode } from './currency-code.decorator';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const TIME_MSG = { message: 'use HH:mm, e.g. 09:30' };

export class CreateActivityDto {
  @ApiProperty() @IsString() @Length(1, LIMITS.title) title: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(0, LIMITS.text) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(0, LIMITS.title) location?: string;
  @ApiPropertyOptional({ example: '09:30' }) @IsOptional() @Matches(TIME, TIME_MSG) startTime?: string;
  @ApiPropertyOptional({ example: '11:00' }) @IsOptional() @Matches(TIME, TIME_MSG) endTime?: string;
}
export class UpdateActivityDto extends PartialType(CreateActivityDto) {}

export class CreateBudgetDto {
  @ApiProperty({ enum: BudgetCategory }) @IsEnum(BudgetCategory) category: BudgetCategory;
  @ApiProperty() @Type(() => Number) @IsNumber() @Min(0) amount: number;
  @CurrencyCode() currency: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(0, LIMITS.title) description?: string;
}
export class UpdateBudgetDto extends PartialType(CreateBudgetDto) {}

export class CreateTransportCostDto {
  @ApiProperty() @IsString() @Length(1, LIMITS.short) fromCity: string;
  @ApiProperty() @IsString() @Length(1, LIMITS.short) toCity: string;
  @ApiPropertyOptional({ enum: TransportMode }) @IsOptional() @IsEnum(TransportMode) mode?: TransportMode;
  @ApiProperty() @Type(() => Number) @IsNumber() @Min(0) amount: number;
  @CurrencyCode() currency: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(0, LIMITS.title) notes?: string;
}
export class UpdateTransportCostDto extends PartialType(CreateTransportCostDto) {}