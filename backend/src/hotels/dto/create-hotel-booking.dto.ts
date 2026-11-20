
import {
  IsArray,
  IsDateString,
  IsInt,
  IsMongoId,
  Min,
  ArrayMinSize,
} from 'class-validator';

export class CreateHotelBookingDto {
  @IsMongoId()
  hotelId: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsMongoId({ each: true })
  roomIds: string[];

  @IsDateString()
  checkIn: string;

  @IsDateString()
  checkOut: string;

  @IsInt()
  @Min(1)
  guests: number;


}
