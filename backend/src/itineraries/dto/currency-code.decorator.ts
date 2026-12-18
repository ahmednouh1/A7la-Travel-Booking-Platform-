import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { SUPPORTED_CURRENCIES } from '../../auth/auth.constants';

/** "eur" -> "EUR", and must be one of the supported currencies (Countries.csv). */
export const CurrencyCode = (required = true) =>
  applyDecorators(
    ApiProperty({ example: 'EUR', required, enum: SUPPORTED_CURRENCIES }),
    ...(required ? [] : [IsOptional()]),
    IsString(),
    Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value)),
    IsIn(SUPPORTED_CURRENCIES, {
      message: `currency must be one of ${SUPPORTED_CURRENCIES.join(', ')}`,
    }),
  );