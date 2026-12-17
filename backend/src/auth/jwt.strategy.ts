import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { Request } from 'express';
import { UsersService } from '../users/users.service';
import { UserStatus } from '../users/schemas/user.schema';
import { AuthUser } from '../common/auth-user.interface';
import { AUTH_COOKIE } from './auth.constants';
import { SessionsService } from './sessions.service';

// ACC-07a: the only API calls allowed while the password is still a temporary one
const ALLOWED_WITH_TEMP_PASSWORD = ['/auth/me', '/auth/change-password', '/auth/logout'];

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private users: UsersService,
    private sessions: SessionsService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req: Request) => req?.cookies?.[AUTH_COOKIE] ?? null,
      ]),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
      passReqToCallback: true,
    });
  }

  async validate(req: Request, payload: { sub: string; sid?: string }): Promise<AuthUser> {
    const user = await this.users.findById(payload.sub);
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Session is no longer valid');
    }
    await this.sessions.touch(payload.sid, user.id); // ACC-06: revoked or 30 minutes idle -> 401

    const path = (req.originalUrl ?? req.url ?? '').split('?')[0];
    if (user.mustChangePassword && !ALLOWED_WITH_TEMP_PASSWORD.some((p) => path.endsWith(p))) {
      throw new ForbiddenException('You must change your temporary password before continuing');
    }
    return {
      sid: payload.sid,
      mustChangePassword: Boolean(user.mustChangePassword),
      emailVerified: user.emailVerified !== false, // ACC-02: older accounts count as verified
      userId: user.id,
      email: user.email,
      role: user.role,
      providerId: user.assignedProviderId?.toString(),
    };
  }
}