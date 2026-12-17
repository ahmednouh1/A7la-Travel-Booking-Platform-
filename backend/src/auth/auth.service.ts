import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { isValidObjectId } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { UsersService } from '../users/users.service';
import { UserStatus } from '../users/schemas/user.schema';
import { toPublicUser } from '../users/user.mapper';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { AdminResetPasswordDto } from './dto/admin-reset-password.dto';
import { LOCK_MINUTES, MAX_FAILED_LOGINS } from './auth.constants';
import { SessionsService } from './sessions.service';

@Injectable()
export class AuthService {
  constructor(
    private users: UsersService,
    private jwt: JwtService,
    private sessions: SessionsService,
  ) {}

  async register(dto: RegisterDto) {
    if (await this.users.existsByEmail(dto.email)) {
      throw new ConflictException('Email is already registered');
    }
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.users.create({
      email: dto.email,
      passwordHash,
      firstName: dto.firstName,
      lastName: dto.lastName,
      termsAcceptedAt: new Date(), // ACC-01: when the user accepted the terms
    });
    return toPublicUser(user);
  }

  async login(dto: LoginDto) {
    const user = await this.users.findByEmailWithPassword(dto.email);
    if (!user) throw new UnauthorizedException('Invalid email or password');

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('This account is suspended or deactivated');
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException(`Account locked until ${user.lockedUntil.toISOString()}`);
    }

    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) {
      user.failedLoginAttempts += 1;
      if (user.failedLoginAttempts >= MAX_FAILED_LOGINS) {
        user.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60 * 1000);
        user.failedLoginAttempts = 0;
      }
      await user.save();
      throw new UnauthorizedException('Invalid email or password');
    }

    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    await user.save();

    const sid = await this.sessions.start(user.id);
    const token = await this.jwt.signAsync({ sub: user.id, role: user.role, sid });
    return { token, user: toPublicUser(user) };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.users.findByIdWithPassword(userId);
    if (!user) throw new UnauthorizedException();

    const ok = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!ok) throw new BadRequestException('Current password is incorrect');
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('New password must be different from the current password');
    }

    user.passwordHash = await bcrypt.hash(dto.newPassword, 10);
    user.mustChangePassword = false;
    await user.save();
    return { message: 'Password changed' };
  }

  async adminResetPassword(targetUserId: string, dto: AdminResetPasswordDto) {
    if (!isValidObjectId(targetUserId)) throw new BadRequestException('Invalid user id');

    const user = await this.users.findByIdWithPassword(targetUserId);
    if (!user) throw new NotFoundException('User not found');

    user.passwordHash = await bcrypt.hash(dto.newPassword, 10);
    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    user.mustChangePassword = true; // ACC-07a: the user must pick a new password at next login
    await user.save();
    await this.sessions.revokeAllForUser(user.id); // log out everywhere
    return { message: `Password reset for ${user.email}. They must change it at their next login.` };
  }

  /** ACC-06: end this session on the server, not only in the browser. */
  async logout(token: string | undefined) {
    if (!token) return;
    try {
      const payload = await this.jwt.verifyAsync<{ sid?: string }>(token, { ignoreExpiration: true });
      if (payload.sid) await this.sessions.revoke(payload.sid);
    } catch {
      // invalid token: nothing to revoke, the cookie is cleared anyway
    }
  }
}
