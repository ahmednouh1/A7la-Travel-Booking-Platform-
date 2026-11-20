import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsDateString, IsIn, IsInt, IsOptional, IsMongoId, IsString, Min, ValidateNested } from 'class-validator';

export class PassengerBaggageDto {
  @ApiProperty({ example: 1, minimum: 0, required: false })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  checkedBags?: number;

  @ApiProperty({ example: 1, minimum: 0, required: false })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  cabinBags?: number;

  @ApiProperty({ example: 0, minimum: 0, required: false })
  @IsOptional() @Type(() => Number) @Min(0)
  extraBaggageKg?: number;
}

export class FlightPassengerDto {
  @ApiProperty({ example: 'John' }) @IsString() firstName: string;
  @ApiProperty({ example: 'Smith' }) @IsString() lastName: string;
  @ApiProperty({ enum: ['ADULT', 'CHILD', 'INFANT'] })
  @IsIn(['ADULT', 'CHILD', 'INFANT']) passengerType: string;
  @ApiProperty({ example: '1995-04-20' }) @IsDateString() dateOfBirth: string;
  @ApiProperty({ example: 'P12345678' }) @IsString() passportNumber: string;
  @ApiProperty({ type: PassengerBaggageDto, required: false })
  @IsOptional() @ValidateNested() @Type(() => PassengerBaggageDto)
  baggage?: PassengerBaggageDto;
}

export class CreateFlightBookingDto {
  @ApiProperty({ example: '64f000000000000000000002' })
  @IsMongoId()
  holdId: string;

  @ApiProperty({ type: [FlightPassengerDto] })
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true })
  @Type(() => FlightPassengerDto)
  passengers: FlightPassengerDto[];
}
