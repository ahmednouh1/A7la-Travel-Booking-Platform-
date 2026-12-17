import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { SUPPORTED_CURRENCIES } from '../../auth/auth.constants';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Kero' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  firstName?: string;

  @ApiPropertyOptional({ example: 'Bassem' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  lastName?: string;

  // ACC-09: digits, spaces or dashes, optional leading +; an empty string removes the phone
  @ApiPropertyOptional({ example: '+20 100 123 4567' })
  @IsOptional()
  @IsString()
  @Matches(/^$|^\+?[0-9][0-9 -]{6,18}[0-9]$/, { message: 'Enter a valid phone number' })
  phone?: string;

  @ApiPropertyOptional({ example: 'EGP', enum: SUPPORTED_CURRENCIES })
  @IsOptional()
  @IsIn(SUPPORTED_CURRENCIES, { message: `preferredCurrency must be one of ${SUPPORTED_CURRENCIES.join(', ')}` })
  preferredCurrency?: string;
}
