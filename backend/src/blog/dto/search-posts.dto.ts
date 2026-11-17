import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, TransformFnParams } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination-query.dto';
import { TAG_MAX_LENGTH } from '../blog.constants';

const trim = ({ value }: TransformFnParams) => (typeof value === 'string' ? value.trim() : value);
const trimLower = ({ value }: TransformFnParams) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class SearchPostsDto extends PaginationQueryDto {
  @ApiPropertyOptional({ example: 'luxor', description: 'Keyword in title, tags or author name (BLG-09)' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ example: 'egypt', description: 'Filter by tag (BLG-02)' })
  @IsOptional()
  @Transform(trimLower)
  @IsString()
  @MaxLength(TAG_MAX_LENGTH)
  tag?: string;
}