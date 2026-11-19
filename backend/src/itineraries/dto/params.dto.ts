import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId } from 'class-validator';

export class IdParams {
  @ApiProperty() @IsMongoId() id: string;
}
export class DayParams extends IdParams {
  @ApiProperty() @IsMongoId() dayId: string;
}