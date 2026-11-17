import { ApiProperty } from '@nestjs/swagger';
import { Transform, TransformFnParams } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { COMMENT_MAX_LENGTH } from '../blog.constants';

const trim = ({ value }: TransformFnParams) => (typeof value === 'string' ? value.trim() : value);

// BLG-05: non-empty, max 500 characters
export class CreateCommentDto {
  @ApiProperty({ example: 'Great tips, thanks!', maxLength: COMMENT_MAX_LENGTH })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(COMMENT_MAX_LENGTH)
  body: string;
}