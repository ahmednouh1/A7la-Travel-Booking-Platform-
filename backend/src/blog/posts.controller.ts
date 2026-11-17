import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AUTH_COOKIE } from '../auth/auth.constants';
import { CurrentUser } from '../common/current-user.decorator';
import type { AuthUser } from '../common/auth-user.interface';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { ApiPagination } from './api-pagination.decorator';
import { CreatePostDto } from './dto/create-post.dto';
import { SearchPostsDto } from './dto/search-posts.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';
import { ParseMongoIdPipe } from './parse-mongo-id.pipe';
import { PostsService } from './posts.service';

@ApiTags('Blog - Posts')
@ApiCookieAuth(AUTH_COOKIE)
@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Create a post as DRAFT or PUBLISHED (BLG-01)' })
  @ApiResponse({ status: 201, description: 'Post created' })
  @ApiResponse({ status: 400, description: 'Missing title/body, too many tags, tag too long' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePostDto) {
    return this.postsService.create(user.userId, dto);
  }

  @Get()
  @ApiPagination()
  @ApiOperation({
    summary: 'Published posts: search by title, tags or author; filter by tag (BLG-02, BLG-09)',
  })
  search(@Query() query: SearchPostsDto) {
    return this.postsService.search(query);
  }

  // Must be declared BEFORE ':id', otherwise "mine" would be treated as an id
  @Get('mine')
  @UseGuards(JwtAuthGuard)
  @ApiPagination()
  @ApiOperation({ summary: 'My posts including drafts (BLG-03)' })
  findMine(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return this.postsService.findMine(user.userId, query);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Get a post (BLG-02). Drafts/hidden posts only for their author or admin' })
  @ApiResponse({ status: 404, description: 'Not found, or not visible to you' })
  findOne(@Param('id', ParseMongoIdPipe) id: string, @CurrentUser() user: AuthUser | null) {
    return this.postsService.findOne(id, user ?? null);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Edit my post: title, body, tags, status (BLG-04, BLG-08)' })
  @ApiResponse({ status: 403, description: 'Not your post' })
  update(
    @Param('id', ParseMongoIdPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdatePostDto,
  ) {
    return this.postsService.update(id, user.userId, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Delete my post with its comments, likes and images (BLG-04)' })
  @ApiResponse({ status: 403, description: 'Not your post' })
  remove(@Param('id', ParseMongoIdPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.postsService.remove(id, user.userId);
  }
}