
import {
  IsDateString,
  IsInt,
  Max,
  IsOptional,
  Min,
} from 'class-validator';

import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SearchAvailableRoomsDto {
  @ApiProperty({
    example: '2026-11-20',
    description: 'Check-in date',
  })
  @IsDateString()
  checkIn: string;

  @ApiProperty({
    example: '2026-11-23',
    description: 'Check-out date',
  })
  @IsDateString()
  checkOut: string;

  @ApiProperty({
    example: 2,
    description: 'Number of guests',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20, { message: 'Guests cannot exceed 20.' })
  guests: number;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional({ example: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  maxPrice?: number;
}
