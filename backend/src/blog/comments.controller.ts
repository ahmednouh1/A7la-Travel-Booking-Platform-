import { Body, Controller, Delete, Param, Patch, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AUTH_COOKIE } from '../auth/auth.constants';
import { CurrentUser } from '../common/current-user.decorator';
import type { AuthUser } from '../common/auth-user.interface';
import { CommentsService } from './comments.service';
import { UpdateCommentDto } from './dto/update-comment.dto';
import { ParseMongoIdPipe } from './parse-mongo-id.pipe';

@ApiTags('Blog - Comments')
@ApiCookieAuth(AUTH_COOKIE)
@UseGuards(JwtAuthGuard)
@Controller('comments')
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Patch(':id')
  @ApiOperation({ summary: 'Edit my comment (BLG-07)' })
  @ApiResponse({ status: 403, description: 'Not your comment' })
  update(
    @Param('id', ParseMongoIdPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateCommentDto,
  ) {
    return this.commentsService.update(id, user.userId, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete my comment (BLG-07)' })
  @ApiResponse({ status: 403, description: 'Not your comment' })
  remove(@Param('id', ParseMongoIdPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.commentsService.remove(id, user.userId);
  }
}