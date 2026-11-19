import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches } from 'class-validator';

/** "eur" -> "EUR", and must be exactly 3 letters. */
export const CurrencyCode = (required = true) =>
  applyDecorators(
    ApiProperty({ example: 'EUR', required }),
    ...(required ? [] : [IsOptional()]),
    IsString(),
    Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value)),
    Matches(/^[A-Z]{3}$/, { message: 'currency must be a 3-letter code such as USD' }),
  );