
import {
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { SearchAvailableRoomsDto } from './search-available-rooms.dto';

export class SearchHotelsDto extends SearchAvailableRoomsDto {
  @ApiProperty({
    example: 'Cairo',
    description: 'Destination city',
  })
  @IsString()
  @MinLength(2)
  destination: string;

  @ApiPropertyOptional({
    example: ['WiFi', 'Swimming Pool'],
    type: [String],
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (Array.isArray(value)) return value;

    if (typeof value === 'string') {
      return value.split(',').map((item) => item.trim());
    }

    return value;
  })
  @IsArray()
  @IsString({ each: true })
  amenities?: string[];

  @ApiPropertyOptional({
    example: 'price',
    enum: ['price', 'name'],
  })
  @IsOptional()
  @IsIn(['price', 'name'])
  sortBy?: string;

  @ApiPropertyOptional({
    example: 'asc',
    enum: ['asc', 'desc'],
  })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: string;
}
