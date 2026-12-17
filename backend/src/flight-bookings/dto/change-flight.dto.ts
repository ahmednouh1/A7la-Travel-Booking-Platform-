import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId } from 'class-validator';

export class ChangeFlightDto {
  @ApiProperty({
    example: '665f1c2b9d3e4a0012345678',
    description: 'The new flight (same airline, route and cabin class)',
  })
  @IsMongoId({ message: 'flightId must be a valid flight id' })
  flightId: string;
}
