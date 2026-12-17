import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PaymentsService } from './payments.service';
import { CreatePaymentDto, PayFlightChangeDto, RetryPaymentDto } from './dto/create-payment.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AUTH_COOKIE } from '../auth/auth.constants';
import { CurrentUser } from '../common/current-user.decorator';
import type { AuthUser } from '../common/auth-user.interface';

@ApiTags('Payments')
@Controller('payments')
export class PaymentsController {
  constructor(private payments: PaymentsService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth(AUTH_COOKIE)
  @ApiOperation({
    summary: 'Start a Stripe test payment for a pending booking (PAY-01)',
  })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePaymentDto) {
    return this.payments.create(dto, user.userId);
  }

  @Post('flight-change')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth(AUTH_COOKIE)
  @ApiOperation({
    summary: 'Pay the price difference of a flight change waiting for payment (FLT-27, optional)',
  })
  payFlightChange(@CurrentUser() user: AuthUser, @Body() dto: PayFlightChangeDto) {
    return this.payments.payFlightChange(dto.bookingId, user.userId, dto.testCard);
  }

  @Post('webhook')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Stripe webhook, confirms the booking after a verified payment (PAY-01)',
  })
  webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string,
  ) {
    return this.payments.handleWebhook(req.rawBody, signature);
  }

  @Post(':id/retry')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth(AUTH_COOKIE)
  @ApiOperation({ summary: 'Retry a failed payment before the hold expires (PAY-01)' })
  retry(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: RetryPaymentDto,
  ) {
    return this.payments.retry(id, user.userId, dto.testCard);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth(AUTH_COOKIE)
  @ApiOperation({ summary: 'Show one of my payments and its status (PAY-01)' })
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.payments.findOne(id, user.userId);
  }
}