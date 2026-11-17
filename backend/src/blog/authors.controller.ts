import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { ApiPagination } from './api-pagination.decorator';
import { ParseMongoIdPipe } from './parse-mongo-id.pipe';
import { PostsService } from './posts.service';

@ApiTags('Blog - Authors')
@Controller('authors')
export class AuthorsController {
  constructor(private readonly postsService: PostsService) {}

  @Get(':id')
  @ApiPagination()
  @ApiOperation({ summary: 'Public author page: name, join date, published posts (BLG-12)' })
  getAuthor(@Param('id', ParseMongoIdPipe) id: string, @Query() query: PaginationQueryDto) {
    return this.postsService.getAuthorPage(id, query);
  }
}