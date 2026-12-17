import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Patch,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiConflictResponse, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { UsersService } from './users.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { toPublicUser } from './user.mapper';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AUTH_COOKIE } from '../auth/auth.constants';
import { CurrentUser } from '../common/current-user.decorator';
import type { AuthUser } from '../common/auth-user.interface';

@ApiTags('Users')
@ApiCookieAuth(AUTH_COOKIE)
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private users: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'View my profile (ACC-11)' })
  async getMe(@CurrentUser() user: AuthUser) {
    const doc = await this.users.findById(user.userId);
    if (!doc) throw new NotFoundException('User not found');
    return toPublicUser(doc);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update my profile (ACC-09)' })
  async updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    const doc = await this.users.updateProfile(user.userId, dto);
    if (!doc) throw new NotFoundException('User not found');
    return toPublicUser(doc);
  }

  @Delete('me')
  @HttpCode(200)
  @ApiOperation({ summary: 'Deactivate my account (ACC-12)' })
  @ApiConflictResponse({ description: 'The user still has an upcoming confirmed flight or hotel booking' })
  async deleteMe(@CurrentUser() user: AuthUser, @Res({ passthrough: true }) res: Response) {
    await this.users.deactivate(user.userId);
    res.clearCookie(AUTH_COOKIE);
    return { message: 'Account deactivated' };
  }
}
