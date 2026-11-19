import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiCookieAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

/** Login required + shows the cookie lock in Swagger. */
export const Auth = () => applyDecorators(UseGuards(JwtAuthGuard), ApiCookieAuth());