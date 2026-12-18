import {
  BadRequestException,
  ForbiddenException,
  HttpException,
} from '@nestjs/common';
import { createHash } from 'crypto';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { MailService } from '../mail/mail.service';
import { subjectFor } from '../notifications/notifications.service';

const sha = (t: string) => createHash('sha256').update(t).digest('hex');

function makeUser(extra: Record<string, unknown> = {}) {
  return {
    id: '64b000000000000000000001',
    email: 'sara@gmail.com',
    firstName: 'Sara',
    status: 'ACTIVE',
    failedLoginAttempts: 3,
    lockedUntil: new Date(Date.now() + 60_000),
    mustChangePassword: true,
    save: jest.fn().mockResolvedValue(undefined),
    ...extra,
  } as any;
}

function setup() {
  const users = {
    existsByEmail: jest.fn().mockResolvedValue(null),
    create: jest.fn(),
    findById: jest.fn(),
    findByEmail: jest.fn(),
    findByEmailVerifyTokenHash: jest.fn(),
    findByPasswordResetTokenHash: jest.fn(),
  };
  const sessions = { revokeAllForUser: jest.fn().mockResolvedValue(undefined) };
  const mail = { sendLater: jest.fn() };
  const config = { get: jest.fn().mockReturnValue('http://localhost:3000/') };
  const service = new AuthService(
    users as any,
    {} as any,
    sessions as any,
    mail as any,
    config as any,
  );
  return { service, users, sessions, mail };
}

const tokenFrom = (url: string) => new URL(url).searchParams.get('token')!;

describe('ACC-02 email verification (bonus)', () => {
  it('registers as unverified, stores only the token hash and emails the link', async () => {
    const { service, users, mail } = setup();
    const user = makeUser();
    users.create.mockImplementation(async (data: any) =>
      Object.assign(user, data),
    );

    const result = await service.register({
      email: 'sara@gmail.com',
      password: 'Pass1234',
      firstName: 'Sara',
      lastName: 'Ali',
      acceptTerms: true,
    });

    expect(users.create.mock.calls[0][0].emailVerified).toBe(false);
    expect(result.emailVerified).toBe(false);
    const sent = mail.sendLater.mock.calls[0][0];
    expect(sent.to).toBe('sara@gmail.com');
    expect(
      sent.action.url.startsWith('http://localhost:3000/verify-email?token='),
    ).toBe(true);
    const token = tokenFrom(sent.action.url);
    expect(user.emailVerifyTokenHash).toBe(sha(token)); // the raw token is never stored
    expect(user.emailVerifyTokenHash).not.toBe(token);
  });

  it('verifies with a valid link and the link then stops working', async () => {
    const { service, users } = setup();
    const user = makeUser({
      emailVerified: false,
      emailVerifyTokenHash: sha('a'.repeat(64)),
      emailVerifySentAt: new Date(),
    });
    users.findByEmailVerifyTokenHash.mockResolvedValue(user);

    await service.verifyEmail('a'.repeat(64));

    expect(users.findByEmailVerifyTokenHash).toHaveBeenCalledWith(
      sha('a'.repeat(64)),
    );
    expect(user.emailVerified).toBe(true);
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);
    expect(user.emailVerifyTokenHash).toBeNull();
  });

  it('rejects a malformed, unknown or expired link', async () => {
    const { service, users } = setup();
    await expect(service.verifyEmail(undefined)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.verifyEmail('not-a-token')).rejects.toBeInstanceOf(
      BadRequestException,
    );

    users.findByEmailVerifyTokenHash.mockResolvedValue(null);
    await expect(service.verifyEmail('b'.repeat(64))).rejects.toThrow(
      'invalid or has already been used',
    );

    const old = makeUser({
      emailVerified: false,
      emailVerifySentAt: new Date(Date.now() - 25 * 3600_000),
    });
    users.findByEmailVerifyTokenHash.mockResolvedValue(old);
    await expect(service.verifyEmail('b'.repeat(64))).rejects.toThrow(
      'expired',
    );
    expect(old.emailVerified).toBe(false);
  });

  it('resend: refused when already verified (older accounts too) or asked within a minute', async () => {
    const { service, users, mail } = setup();
    users.findById.mockResolvedValue(makeUser({ emailVerified: undefined }));
    await expect(service.resendVerification('u')).rejects.toThrow(
      'already verified',
    );

    users.findById.mockResolvedValue(
      makeUser({ emailVerified: false, emailVerifySentAt: new Date() }),
    );
    const error = await service.resendVerification('u').catch((e) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(429);

    users.findById.mockResolvedValue(
      makeUser({
        emailVerified: false,
        emailVerifySentAt: new Date(Date.now() - 120_000),
      }),
    );
    await service.resendVerification('u');
    expect(mail.sendLater).toHaveBeenCalledTimes(1);
  });
});

describe('ACC-07 forgotten password (bonus)', () => {
  it('gives the same answer for unknown, suspended and recently-emailed accounts, without sending', async () => {
    const { service, users, mail } = setup();
    users.findByEmail.mockResolvedValue(null);
    const unknown = await service.forgotPassword('nobody@gmail.com');

    users.findByEmail.mockResolvedValue(makeUser({ status: 'SUSPENDED' }));
    const suspended = await service.forgotPassword('sara@gmail.com');

    users.findByEmail.mockResolvedValue(
      makeUser({ passwordResetSentAt: new Date() }),
    );
    const recent = await service.forgotPassword('sara@gmail.com');

    expect(suspended).toEqual(unknown);
    expect(recent).toEqual(unknown);
    expect(mail.sendLater).not.toHaveBeenCalled();
  });

  it('emails a 30-minute link and stores only its hash', async () => {
    const { service, users, mail } = setup();
    const user = makeUser();
    users.findByEmail.mockResolvedValue(user);

    await service.forgotPassword('sara@gmail.com');

    const url = mail.sendLater.mock.calls[0][0].action.url;
    expect(url.startsWith('http://localhost:3000/reset-password?token=')).toBe(
      true,
    );
    expect(user.passwordResetTokenHash).toBe(sha(tokenFrom(url)));
    const minutes = (user.passwordResetExpires.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(29);
    expect(minutes).toBeLessThanOrEqual(30);
  });

  it('resets the password once: unlocks, clears the temp-password flag and logs out everywhere', async () => {
    const { service, users, sessions } = setup();
    const user = makeUser({
      passwordHash: 'old',
      passwordResetTokenHash: sha('c'.repeat(64)),
      passwordResetExpires: new Date(Date.now() + 60_000),
      emailVerified: false,
    });
    users.findByPasswordResetTokenHash.mockResolvedValue(user);

    await service.resetPassword({
      token: 'c'.repeat(64),
      newPassword: 'NewPass123',
    });

    expect(await bcrypt.compare('NewPass123', user.passwordHash)).toBe(true);
    expect(user.passwordResetTokenHash).toBeNull();
    expect(user.passwordResetExpires).toBeNull();
    expect(user.lockedUntil).toBeNull();
    expect(user.failedLoginAttempts).toBe(0);
    expect(user.mustChangePassword).toBe(false);
    expect(user.emailVerified).toBe(true); // the link proved the address
    expect(sessions.revokeAllForUser).toHaveBeenCalledWith(user.id);
  });

  it('rejects an unknown or expired link, and a suspended account', async () => {
    const { service, users } = setup();
    users.findByPasswordResetTokenHash.mockResolvedValue(null);
    await expect(
      service.resetPassword({
        token: 'd'.repeat(64),
        newPassword: 'NewPass123',
      }),
    ).rejects.toThrow('invalid or has expired');

    users.findByPasswordResetTokenHash.mockResolvedValue(
      makeUser({ passwordResetExpires: new Date(Date.now() - 1000) }),
    );
    await expect(
      service.resetPassword({
        token: 'd'.repeat(64),
        newPassword: 'NewPass123',
      }),
    ).rejects.toThrow('invalid or has expired');

    users.findByPasswordResetTokenHash.mockResolvedValue(
      makeUser({
        status: 'SUSPENDED',
        passwordResetExpires: new Date(Date.now() + 60_000),
      }),
    );
    await expect(
      service.resetPassword({
        token: 'd'.repeat(64),
        newPassword: 'NewPass123',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('MailService and email notifications (bonus)', () => {
  it('without SMTP settings nothing is sent and no error is thrown', async () => {
    const mail = new MailService({ get: () => undefined } as any);
    expect(mail.enabled).toBe(false);
    await expect(
      mail.send({ to: 'sara@gmail.com', subject: 'Hi', text: 'Hello' }),
    ).resolves.toBe(false);
  });

  it('skips reserved domains such as the evaluation accounts (@a7la.test)', async () => {
    const values: Record<string, string> = {
      SMTP_HOST: 'smtp.example.com',
      SMTP_USER: 'u',
      SMTP_PASS: 'p',
    };
    const mail = new MailService({ get: (k: string) => values[k] } as any);
    expect(mail.enabled).toBe(true);
    await expect(
      mail.send({ to: 'eval.u1.main@a7la.test', subject: 'Hi', text: 'Hello' }),
    ).resolves.toBe(false);
  });

  it('turns a notification type into a readable subject', () => {
    expect(subjectFor('BOOKING_CONFIRMED')).toBe('Booking confirmed');
    expect(subjectFor('')).toBe('New notification');
  });
});
