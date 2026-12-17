import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId, ValidateIf } from 'class-validator';

export class AttachItineraryDto {
  @ApiProperty({
    example: '665f1c2b9d3e4a0012345678',
    nullable: true,
    description:
      'One of my public itineraries, or null to remove the attached itinerary',
  })
  @ValidateIf((_, value) => value !== null)
  @IsMongoId({ message: 'itineraryId must be a valid id or null' })
  itineraryId: string | null;
}
