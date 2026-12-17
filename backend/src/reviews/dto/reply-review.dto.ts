import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class ReplyReviewDto {
  @ApiProperty({
    example:
      'Thank you for staying with us! We have passed your note to the breakfast team.',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Reply text is required' })
  @MaxLength(1000)
  text: string;
}
