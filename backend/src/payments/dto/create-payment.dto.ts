import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsMongoId, IsOptional } from 'class-validator';
import { BookingType } from '../booking-type.enum';

export enum TestCard {
  SUCCESS = 'success',
  DECLINED = 'declined',
}

export class CreatePaymentDto {
  @ApiProperty({ enum: BookingType })
  @IsEnum(BookingType)
  bookingType: BookingType;

  @ApiProperty({ description: 'Id of the Pending Payment booking' })
  @IsMongoId()
  bookingId: string;

  @ApiPropertyOptional({
    enum: TestCard,
    description: 'Stripe test mode only: pay with a Stripe test card',
  })
  @IsOptional()
  @IsEnum(TestCard)
  testCard?: TestCard;
}

export class RetryPaymentDto {
  @ApiPropertyOptional({
    enum: TestCard,
    description: 'Stripe test mode only: pay with a Stripe test card',
  })
  @IsOptional()
  @IsEnum(TestCard)
  testCard?: TestCard;
}
/** FLT-27 (optional): pay the price difference of a flight change */
export class PayFlightChangeDto {
  @ApiProperty({ description: 'Id of the confirmed flight booking with a change waiting for payment' })
  @IsMongoId()
  bookingId: string;

  @ApiPropertyOptional({
    enum: TestCard,
    description: 'Stripe test mode only: pay with a Stripe test card',
  })
  @IsOptional()
  @IsEnum(TestCard)
  testCard?: TestCard;
}
