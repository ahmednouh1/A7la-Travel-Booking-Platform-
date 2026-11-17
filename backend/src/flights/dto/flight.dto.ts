import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';

export class CabinDto {
  @IsString() cabinId: string;
  @IsIn(['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST']) cabin: string;
  @Type(() => Number) @IsNumber() @Min(0) price: number;
  @Type(() => Number) @IsInt() @Min(0) totalSeats: number;
}
export class CreateFlightDto {
  @IsString() airlineId: string;
  @IsString() flightNumber: string;
  @IsString() departureAirportCode: string;
  @IsString() arrivalAirportCode: string;
  @IsDateString() departureAt: string;
  @IsDateString() arrivalAt: string;
  @IsOptional() @IsString() aircraft?: string;
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => CabinDto) cabins: CabinDto[];
}
export class UpdateFlightDto {
  @IsOptional() @IsString() flightNumber?: string;
  @IsOptional() @IsString() departureAirportCode?: string;
  @IsOptional() @IsString() arrivalAirportCode?: string;
  @IsOptional() @IsDateString() departureAt?: string;
  @IsOptional() @IsDateString() arrivalAt?: string;
  @IsOptional() @IsString() aircraft?: string;
  @IsOptional() @IsIn(['SCHEDULED', 'DELAYED']) status?: string;
}
export class UpdateCabinDto {
  @IsOptional() @IsIn(['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST']) cabin?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) price?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) totalSeats?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) availableSeats?: number;
}

export class CreateCabinDto {
  @IsString() cabinId: string;
  @IsIn(['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST']) cabin: string;
  @Type(() => Number) @IsNumber() @Min(0) price: number;
  @Type(() => Number) @IsInt() @Min(0) totalSeats: number;
}
