import {
  Controller,
  Get,
  HttpCode,
  Param,
  ParseEnumPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { PoliciesService } from './policies.service';
import { BookingType } from './booking-type.enum';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AUTH_COOKIE } from '../auth/auth.constants';
import { CurrentUser } from '../common/current-user.decorator';
import type { AuthUser } from '../common/auth-user.interface';

@ApiTags('Payments')
@ApiCookieAuth(AUTH_COOKIE)
@UseGuards(JwtAuthGuard)
@Controller('bookings')
export class PoliciesController {
  constructor(private policies: PoliciesService) {}

  @Get(':type/:id/policies')
  @ApiParam({ name: 'type', enum: BookingType })
  @ApiOperation({ summary: 'Show the provider policies for a booking (PAY-02)' })
  getPolicies(
    @CurrentUser() user: AuthUser,
    @Param('type', new ParseEnumPipe(BookingType)) type: BookingType,
    @Param('id') id: string,
  ) {
    return this.policies.getPolicies(type, id, user.userId);
  }

  @Post(':type/:id/accept-policies')
  @HttpCode(200)
  @ApiParam({ name: 'type', enum: BookingType })
  @ApiOperation({
    summary: 'Accept the policies before paying, saved with a timestamp (PAY-02)',
  })
  acceptPolicies(
    @CurrentUser() user: AuthUser,
    @Param('type', new ParseEnumPipe(BookingType)) type: BookingType,
    @Param('id') id: string,
  ) {
    return this.policies.acceptPolicies(type, id, user.userId);
  }
}