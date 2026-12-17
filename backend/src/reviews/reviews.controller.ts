import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ReviewsService } from './reviews.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { ReplyReviewDto } from './dto/reply-review.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AUTH_COOKIE } from '../auth/auth.constants';
import { CurrentUser } from '../common/current-user.decorator';
import type { AuthUser } from '../common/auth-user.interface';
import { ParseMongoIdPipe } from '../common/parse-mongo-id.pipe';
import { PaginationQueryDto } from '../common/pagination-query.dto';

@ApiTags('Reviews')
@Controller()
export class ReviewsController {
  constructor(private reviews: ReviewsService) {}

  @Post('hotel-bookings/:id/review')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth(AUTH_COOKIE)
  @ApiOperation({ summary: 'Review a hotel after a completed stay (HTL-23)' })
  create(
    @Param('id', ParseMongoIdPipe) bookingId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviews.create(bookingId, user, dto);
  }

  @Patch('reviews/:id')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth(AUTH_COOKIE)
  @ApiOperation({ summary: 'Edit my review (HTL-23)' })
  update(
    @Param('id', ParseMongoIdPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateReviewDto,
  ) {
    return this.reviews.update(id, user, dto);
  }

  @Delete('reviews/:id')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth(AUTH_COOKIE)
  @ApiOperation({ summary: 'Delete my review (author or admin) (HTL-23)' })
  remove(@Param('id', ParseMongoIdPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.reviews.remove(id, user);
  }

  @Post('reviews/:id/reply')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth(AUTH_COOKIE)
  @ApiOperation({ summary: "Reply to a review of my hotel, or edit my reply (hotel moderator) (HTL-26, optional)" })
  reply(
    @Param('id', ParseMongoIdPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: ReplyReviewDto,
  ) {
    return this.reviews.reply(id, user, dto);
  }

  @Delete('reviews/:id/reply')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth(AUTH_COOKIE)
  @ApiOperation({ summary: 'Delete the reply to a review (hotel moderator or admin) (HTL-26, optional)' })
  removeReply(@Param('id', ParseMongoIdPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.reviews.removeReply(id, user);
  }

  @Get('hotels/:id/reviews')
  @ApiOperation({ summary: "Public list of a hotel's reviews + average rating (HTL-24)" })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  @ApiQuery({ name: 'sort', required: false, enum: ['newest', 'oldest', 'rating'] })
  list(@Param('id', ParseMongoIdPipe) hotelId: string, @Query() query: PaginationQueryDto) {
    return this.reviews.listForHotel(hotelId, query);
  }
}
