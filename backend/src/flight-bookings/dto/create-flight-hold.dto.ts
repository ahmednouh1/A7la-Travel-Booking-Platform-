import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsMongoId, IsNotEmpty, IsString, Max, MaxLength, Min } from 'class-validator';

/** Most passengers one booking may carry (airline-style group limit). */
export const MAX_PASSENGERS_PER_BOOKING = 9;

export class CreateFlightHoldDto {
  @ApiProperty({ example: '64f000000000000000000001' })
  @IsMongoId()
  flightId: string;

  @ApiProperty({ example: 'ECONOMY-01' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  cabinId: string;

  @ApiProperty({ example: 2, minimum: 1, maximum: MAX_PASSENGERS_PER_BOOKING })
  @IsInt()
  @Min(1)
  @Max(MAX_PASSENGERS_PER_BOOKING)
  passengerCount: number;
}
