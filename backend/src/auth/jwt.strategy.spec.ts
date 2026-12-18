import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';
import { UserStatus } from '../users/schemas/user.schema';

const user = (extra = {}) => ({ id: 'u1', email: 'u@test.com', role: 'USER', status: UserStatus.ACTIVE, assignedProviderId: null, mustChangePassword: false, ...extra });

function setup(found: unknown) {
  const users = { findById: jest.fn().mockResolvedValue(found) };
  const sessions = { touch: jest.fn().mockResolvedValue(undefined) };
  const config = { getOrThrow: () => 'secret' };
  return { strategy: new JwtStrategy(config as any, users as any, sessions as any), sessions };
}
const req = (url: string) => ({ originalUrl: url }) as any;

describe('JwtStrategy', () => {
  it('checks the server-side session on every request (ACC-06)', async () => {
    const { strategy, sessions } = setup(user());
    await strategy.validate(req('/api/flight-bookings'), { sub: 'u1', sid: 's1' });
    expect(sessions.touch).toHaveBeenCalledWith('s1', 'u1');
  });

  it('rejects suspended accounts', async () => {
    const { strategy } = setup(user({ status: UserStatus.SUSPENDED }));
    await expect(strategy.validate(req('/api/auth/me'), { sub: 'u1', sid: 's1' })).rejects.toThrow(UnauthorizedException);
  });

  it('with a temporary password only allows me, change-password and logout (ACC-07a)', async () => {
    const { strategy } = setup(user({ mustChangePassword: true }));
    await expect(strategy.validate(req('/api/flight-bookings'), { sub: 'u1', sid: 's1' })).rejects.toThrow(ForbiddenException);
    for (const ok of ['/api/auth/me', '/api/auth/change-password', '/api/auth/logout']) {
      await expect(strategy.validate(req(ok), { sub: 'u1', sid: 's1' })).resolves.toEqual(expect.objectContaining({ mustChangePassword: true }));
    }
  });
});
