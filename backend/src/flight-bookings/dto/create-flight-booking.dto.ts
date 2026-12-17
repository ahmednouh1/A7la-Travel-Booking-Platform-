import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsMongoId, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { MAX_PASSENGERS_PER_BOOKING } from './create-flight-hold.dto';

export class PassengerBaggageDto {
  @ApiProperty({ example: 1, minimum: 0, required: false })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10)
  checkedBags?: number;

  @ApiProperty({ example: 1, minimum: 0, required: false })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(5)
  cabinBags?: number;

  @ApiProperty({ example: 0, minimum: 0, required: false })
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100)
  extraBaggageKg?: number;
}

export class FlightPassengerDto {
  @ApiProperty({ example: 'John' }) @IsString() @IsNotEmpty() @MaxLength(50) firstName: string;
  @ApiProperty({ example: 'Smith' }) @IsString() @IsNotEmpty() @MaxLength(50) lastName: string;
  @ApiProperty({ enum: ['ADULT', 'CHILD', 'INFANT'] })
  @IsIn(['ADULT', 'CHILD', 'INFANT']) passengerType: string;
  @ApiProperty({ example: '1995-04-20' }) @IsDateString() dateOfBirth: string;
  @ApiProperty({ example: 'P12345678' }) @IsString() @IsNotEmpty() @MaxLength(20) passportNumber: string;
  @ApiProperty({ type: PassengerBaggageDto, required: false })
  @IsOptional() @ValidateNested() @Type(() => PassengerBaggageDto)
  baggage?: PassengerBaggageDto;
}

export class CreateFlightBookingDto {
  @ApiProperty({ example: '64f000000000000000000002' })
  @IsMongoId()
  holdId: string;

  @ApiProperty({ type: [FlightPassengerDto] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(MAX_PASSENGERS_PER_BOOKING) @ValidateNested({ each: true })
  @Type(() => FlightPassengerDto)
  passengers: FlightPassengerDto[];
}
