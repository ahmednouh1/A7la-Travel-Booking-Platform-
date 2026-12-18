import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsMongoId, IsString, Max, Min } from 'class-validator';

export const MAX_FLIGHT_PASSENGERS = 9;

export class CreateFlightHoldDto {
  @ApiProperty({ example: '64f000000000000000000001' })
  @IsMongoId()
  flightId: string;

  @ApiProperty({ example: 'ECONOMY-01' })
  @IsString()
  cabinId: string;

  @ApiProperty({ example: 2, minimum: 1, maximum: MAX_FLIGHT_PASSENGERS })
  @IsInt()
  @Min(1)
  @Max(MAX_FLIGHT_PASSENGERS)
  passengerCount: number;
}
