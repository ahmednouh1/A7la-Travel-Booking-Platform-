
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  Min,
} from 'class-validator';

import { RoomNightStatus } from '../schemas/room-night.schema';

export class ManageAvailabilityDto {
  @IsArray()
  @IsDateString({}, { each: true })
  dates: string[];

  @IsEnum(RoomNightStatus)
  status: RoomNightStatus;

  @IsOptional()
  @IsNumber()
  @Min(0)
  pricePerNight?: number;
}
