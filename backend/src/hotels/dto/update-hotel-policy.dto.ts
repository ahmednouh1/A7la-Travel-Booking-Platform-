
import {
  IsArray,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';

export class UpdateHotelPolicyDto {
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'Check-in time must use HH:mm format',
  })
  checkInTime?: string;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'Check-out time must use HH:mm format',
  })
  checkOutTime?: string;

  @IsOptional()
  @IsString()
  @MinLength(5)
  cancellationPolicy?: string;

  @IsOptional()
  @IsString()
  @MinLength(5)
  refundPolicy?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  houseRules?: string[];
}
