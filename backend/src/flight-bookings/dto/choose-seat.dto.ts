import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsString, Matches, Min } from 'class-validator';

export class ChooseSeatDto {
  @ApiProperty({
    example: 0,
    description:
      'Position of the passenger in the booking (0 = first passenger)',
  })
  @IsInt()
  @Min(0)
  passengerIndex: number;

  @ApiProperty({ example: '12C', description: 'Seat label from the seat map' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(/^[1-9][0-9]{0,2}[A-F]$/, { message: 'seat must look like 12C' })
  seat: string;
}
