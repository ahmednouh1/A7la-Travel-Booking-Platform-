import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsMongoId, IsString, Min } from 'class-validator';

export class CreateFlightHoldDto {
  @ApiProperty({ example: '64f000000000000000000001' })
  @IsMongoId()
  flightId: string;

  @ApiProperty({ example: 'ECONOMY-01' })
  @IsString()
  cabinId: string;

  @ApiProperty({ example: 2, minimum: 1 })
  @IsInt()
  @Min(1)
  passengerCount: number;
}
