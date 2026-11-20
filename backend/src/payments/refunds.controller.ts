import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RefundsService } from './refunds.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AUTH_COOKIE } from '../auth/auth.constants';
import { CurrentUser } from '../common/current-user.decorator';
import type { AuthUser } from '../common/auth-user.interface';

@ApiTags('Payments')
@ApiCookieAuth(AUTH_COOKIE)
@UseGuards(JwtAuthGuard)
@Controller('refunds')
export class RefundsController {
  constructor(private refunds: RefundsService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Show one of my refunds and its status (PAY-03)' })
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.refunds.findOne(id, user.userId);
  }
}