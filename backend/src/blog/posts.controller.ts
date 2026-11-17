import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AUTH_COOKIE } from '../auth/auth.constants';
import { CurrentUser } from '../common/current-user.decorator';
import type { AuthUser } from '../common/auth-user.interface';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { ApiPagination } from './api-pagination.decorator';
import { CommentsService } from './comments.service';
import { CreateCommentDto } from './dto/create-comment.dto';
import { CreatePostDto } from './dto/create-post.dto';
import { SearchPostsDto } from './dto/search-posts.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { LikesService } from './likes.service';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';
import { ParseMongoIdPipe } from './parse-mongo-id.pipe';
import { PostsService } from './posts.service';

@ApiTags('Blog - Posts')
@ApiCookieAuth(AUTH_COOKIE)
@Controller('posts')
export class PostsController {
  constructor(
    private readonly postsService: PostsService,
    private readonly commentsService: CommentsService,
    private readonly likesService: LikesService,
  ) {}

  // ---------------- Posts ----------------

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
  @ApiOperation({
    summary: 'Post page: post, like count, likedByMe, first 10 comments (BLG-02)',
  })
  @ApiResponse({ status: 404, description: 'Not found, or not visible to you' })
  async findOne(@Param('id', ParseMongoIdPipe) id: string, @CurrentUser() user: AuthUser | null) {
    const viewer = user ?? null;
    const post = await this.postsService.findOne(id, viewer); // throws 404 if not visible

    const [comments, likedByMe] = await Promise.all([
      this.commentsService.findForPost(id, viewer, { page: 1, limit: 10 }),
      this.likesService.isLikedBy(id, viewer?.userId),
    ]);

    return { ...post, likedByMe, comments };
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

  // ---------------- Comments ----------------

  @Post(':id/comments')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Comment on a published post, max 500 chars (BLG-05)' })
  @ApiResponse({ status: 404, description: 'Post not found or not published' })
  addComment(
    @Param('id', ParseMongoIdPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateCommentDto,
  ) {
    return this.commentsService.create(id, user.userId, dto);
  }

  @Get(':id/comments')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiPagination()
  @ApiOperation({ summary: 'Comments of a post, oldest first (BLG-05, GEN-05)' })
  async getComments(
    @Param('id', ParseMongoIdPipe) id: string,
    @CurrentUser() user: AuthUser | null,
    @Query() query: PaginationQueryDto,
  ) {
    await this.postsService.findOne(id, user ?? null); // 404 if the post isn't visible
    return this.commentsService.findForPost(id, user ?? null, query);
  }

  // ---------------- Likes ----------------

  @Post(':id/like')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Like a post, once per user (BLG-06)' })
  @ApiResponse({ status: 409, description: 'Already liked' })
  like(@Param('id', ParseMongoIdPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.likesService.like(id, user.userId);
  }

  @Delete(':id/like')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Remove my like (BLG-06)' })
  @ApiResponse({ status: 404, description: 'You have not liked this post' })
  unlike(@Param('id', ParseMongoIdPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.likesService.unlike(id, user.userId);
  }
}