import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength,
} from 'class-validator';
import {
  MAX_TAGS, POST_BODY_MAX_LENGTH, POST_TITLE_MAX_LENGTH, TAG_MAX_LENGTH,
} from '../blog.constants';
import { PostStatus } from '../schemas/post.schema';

const trim = ({ value }: TransformFnParams) => (typeof value === 'string' ? value.trim() : value);

// BLG-08: tags are trimmed, lowercased and de-duplicated before validation
const normalizeTags = ({ value }: TransformFnParams) =>
  Array.isArray(value)
    ? [...new Set(value.map((t: unknown) => (typeof t === 'string' ? t.trim().toLowerCase() : t)))]
    : value;

export class CreatePostDto {
  @ApiProperty({ example: 'Three days in Luxor', maxLength: POST_TITLE_MAX_LENGTH })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(POST_TITLE_MAX_LENGTH)
  title: string;

  @ApiProperty({ example: 'We started our trip at Karnak temple...' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(POST_BODY_MAX_LENGTH)
  body: string;

  @ApiPropertyOptional({ example: ['egypt', 'luxor'], type: [String], maxItems: MAX_TAGS })
  @IsOptional()
  @Transform(normalizeTags)
  @IsArray()
  @ArrayMaxSize(MAX_TAGS)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(TAG_MAX_LENGTH, { each: true })
  tags?: string[];

  @ApiPropertyOptional({ enum: PostStatus, default: PostStatus.DRAFT })
  @IsOptional()
  @IsEnum(PostStatus)
  status?: PostStatus;
}