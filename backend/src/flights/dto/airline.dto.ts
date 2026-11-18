import { IsObject, IsOptional, IsString, Length, Matches } from 'class-validator';
export class CreateAirlineDto {
  @IsString() @Length(2, 120) name: string;
  @IsString() @Matches(/^[A-Za-z0-9]{2,3}$/) code: string;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() logoUrl?: string;
  @IsOptional() @IsObject() baggagePolicy?: Record<string, unknown>;
  @IsOptional() @IsObject() cancellationPolicy?: Record<string, unknown>;
}
export class UpdateAirlineDto {
  @IsOptional() @IsString() @Length(2, 120) name?: string;
  @IsOptional() @IsString() @Matches(/^[A-Za-z0-9]{2,3}$/) code?: string;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() logoUrl?: string;
  @IsOptional() @IsObject() baggagePolicy?: Record<string, unknown>;
  @IsOptional() @IsObject() cancellationPolicy?: Record<string, unknown>;
}
