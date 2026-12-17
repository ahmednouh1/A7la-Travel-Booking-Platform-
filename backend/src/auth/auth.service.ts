import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { isValidObjectId } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';
import { UserStatus } from '../users/schemas/user.schema';
import { toPublicUser } from '../users/user.mapper';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { AdminResetPasswordDto } from './dto/admin-reset-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import {
  EMAIL_RESEND_SECONDS,
  LOCK_MINUTES,
  MAX_FAILED_LOGINS,
  RESET_PASSWORD_MINUTES,
  VERIFY_EMAIL_HOURS,
} from './auth.constants';
import { SessionsService } from './sessions.service';
import { MailService } from '../mail/mail.service';
import type { UserDocument } from '../users/schemas/user.schema';

/** A random one-time token for an email link; only its hash is stored. */
function newLinkToken() {
  const token = randomBytes(32).toString('hex');
  return { token, hash: hashToken(token) };
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function sentRecently(at: Date | null | undefined) {
  return Boolean(at && Date.now() - at.getTime() < EMAIL_RESEND_SECONDS * 1000);
}

const FORGOT_PASSWORD_REPLY = {
  message: 'If an account exists for this email, we have sent a link to reset the password. It works for 30 minutes.',
};

@Injectable()
export class AuthService {
  constructor(
    private users: UsersService,
    private jwt: JwtService,
    private sessions: SessionsService,
    private mail: MailService,
    private config: ConfigService,
  ) {}

  private link(path: string, token: string) {
    const base = (this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000').replace(/\/+$/, '');
    return `${base}${path}?token=${token}`;
  }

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
      emailVerified: false, // ACC-02 (bonus): verified when the emailed link is opened
    });
    await this.sendVerificationEmail(user);
    return toPublicUser(user);
  }

  /** ACC-02 (bonus): email a new one-time verification link (an older link stops working). */
  private async sendVerificationEmail(user: UserDocument) {
    const { token, hash } = newLinkToken();
    user.emailVerifyTokenHash = hash;
    user.emailVerifySentAt = new Date();
    await user.save();
    this.mail.sendLater({
      to: user.email,
      subject: 'Verify your email address',
      text: `Hi ${user.firstName},\n\nWelcome to A7la Travel! Please confirm that this is your email address. The link works for ${VERIFY_EMAIL_HOURS} hours.`,
      action: { label: 'Verify my email', url: this.link('/verify-email', token) },
    });
  }

  /** ACC-02 (bonus): GET /auth/verify-email?token=... from the emailed link. */
  async verifyEmail(token: string | undefined) {
    if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
      throw new BadRequestException('This verification link is invalid');
    }
    const user = await this.users.findByEmailVerifyTokenHash(hashToken(token));
    if (!user) {
      throw new BadRequestException('This verification link is invalid or has already been used');
    }
    const age = Date.now() - (user.emailVerifySentAt?.getTime() ?? 0);
    if (age > VERIFY_EMAIL_HOURS * 60 * 60 * 1000) {
      throw new BadRequestException('This verification link has expired. Log in and ask for a new one.');
    }
    user.emailVerified = true;
    user.emailVerifiedAt = new Date();
    user.emailVerifyTokenHash = null;
    await user.save();
    return { message: 'Your email address is verified.' };
  }

  /** ACC-02 (bonus): the logged-in user asks for a new verification email. */
  async resendVerification(userId: string) {
    const user = await this.users.findById(userId);
    if (!user) throw new UnauthorizedException();
    if (user.emailVerified !== false) {
      throw new BadRequestException('Your email address is already verified');
    }
    if (sentRecently(user.emailVerifySentAt)) {
      throw new HttpException('Please wait a minute before asking for another email', HttpStatus.TOO_MANY_REQUESTS);
    }
    await this.sendVerificationEmail(user);
    return { message: `We sent a new verification link to ${user.email}.` };
  }

  /**
   * ACC-07 (bonus): email a one-time reset link. The answer is the same whether the email is
   * registered or not, so this cannot be used to find out who has an account.
   */
  async forgotPassword(email: string) {
    const user = await this.users.findByEmail(email);
    if (!user || user.status !== UserStatus.ACTIVE || sentRecently(user.passwordResetSentAt)) {
      return FORGOT_PASSWORD_REPLY;
    }
    const { token, hash } = newLinkToken();
    user.passwordResetTokenHash = hash;
    user.passwordResetExpires = new Date(Date.now() + RESET_PASSWORD_MINUTES * 60 * 1000);
    user.passwordResetSentAt = new Date();
    await user.save();
    this.mail.sendLater({
      to: user.email,
      subject: 'Reset your password',
      text: `Hi ${user.firstName},\n\nWe received a request to reset your A7la Travel password. The link works for ${RESET_PASSWORD_MINUTES} minutes and can be used once.\n\nIf you did not ask for this, ignore this email: your password stays the same.`,
      action: { label: 'Choose a new password', url: this.link('/reset-password', token) },
    });
    return FORGOT_PASSWORD_REPLY;
  }

  /** ACC-07 (bonus): set a new password from the emailed link. */
  async resetPassword(dto: ResetPasswordDto) {
    const user = await this.users.findByPasswordResetTokenHash(hashToken(dto.token));
    const expired = !user?.passwordResetExpires || user.passwordResetExpires < new Date();
    if (!user || expired) {
      throw new BadRequestException('This reset link is invalid or has expired. Please ask for a new one.');
    }
    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('This account is suspended or deactivated');
    }

    user.passwordHash = await bcrypt.hash(dto.newPassword, 10);
    user.passwordResetTokenHash = null; // the link works only once
    user.passwordResetExpires = null;
    user.failedLoginAttempts = 0; // a locked account is unlocked
    user.lockedUntil = null;
    user.mustChangePassword = false; // the user chose this password themselves
    if (user.emailVerified === false) {
      // opening a link sent to this address proves the user owns it
      user.emailVerified = true;
      user.emailVerifiedAt = new Date();
    }
    await user.save();
    await this.sessions.revokeAllForUser(user.id); // log out everywhere

    this.mail.sendLater({
      to: user.email,
      subject: 'Your password was changed',
      text: `Hi ${user.firstName},\n\nThe password of your A7la Travel account was just changed using a reset link, and you were logged out on all devices.\n\nIf this was not you, contact the A7la Travel support team immediately.`,
    });
    return { message: 'Your password has been reset. You can log in with your new password.' };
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
