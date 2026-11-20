import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { ApiPagination } from './api-pagination.decorator';
import { PostsService } from './posts.service';

@ApiTags('Blog - Tags')
@Controller('tags')
export class TagsController {
  constructor(private readonly postsService: PostsService) {}

  @Get(':tag/posts')
  @ApiPagination()
  @ApiOperation({ summary: 'Published posts with this tag (BLG-08)' })
  findByTag(@Param('tag') tag: string, @Query() query: PaginationQueryDto) {
    return this.postsService.search({ ...query, tag: tag.trim().toLowerCase() });
  }
}