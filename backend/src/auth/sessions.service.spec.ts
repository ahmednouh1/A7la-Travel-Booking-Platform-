import { UnauthorizedException } from '@nestjs/common';
import { Types } from 'mongoose';
import { SessionsService } from './sessions.service';

const USER_ID = new Types.ObjectId().toString();
const minutesAgo = (m: number) => new Date(Date.now() - m * 60 * 1000);

function setup(session: Record<string, unknown> | null) {
  const doc = session && ({ ...session, save: jest.fn() } as Record<string, any>);
  const model = {
    create: jest.fn(),
    findOne: jest.fn().mockResolvedValue(doc),
    updateOne: jest.fn(),
    updateMany: jest.fn(),
  };
  return { service: new SessionsService(model as any), model, doc };
}

describe('SessionsService (ACC-06)', () => {
  it('starts a session with a random id', async () => {
    const { service, model } = setup(null);
    const sid = await service.start(USER_ID);
    expect(sid).toMatch(/^[0-9a-f-]{36}$/);
    expect(model.create).toHaveBeenCalledWith(expect.objectContaining({ sid, lastSeenAt: expect.any(Date) }));
  });

  it('rejects tokens without a session id (issued before this change)', async () => {
    const { service } = setup(null);
    await expect(service.touch(undefined, USER_ID)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a logged-out (revoked) session', async () => {
    const { service } = setup({ _id: 1, lastSeenAt: new Date(), revokedAt: new Date() });
    await expect(service.touch('sid', USER_ID)).rejects.toThrow(/no longer valid/);
  });

  it('expires a session after 30 minutes without activity and revokes it', async () => {
    const { service, doc } = setup({ _id: 1, lastSeenAt: minutesAgo(31), revokedAt: null });
    await expect(service.touch('sid', USER_ID)).rejects.toThrow(/30 minutes of inactivity/);
    expect(doc!.revokedAt).toBeInstanceOf(Date);
    expect(doc!.save).toHaveBeenCalled();
  });

  it('keeps an active session and records activity at most once a minute', async () => {
    const fresh = setup({ _id: 1, lastSeenAt: new Date(), revokedAt: null });
    await expect(fresh.service.touch('sid', USER_ID)).resolves.toBeUndefined();
    expect(fresh.model.updateOne).not.toHaveBeenCalled();

    const older = setup({ _id: 1, lastSeenAt: minutesAgo(5), revokedAt: null });
    await older.service.touch('sid', USER_ID);
    expect(older.model.updateOne).toHaveBeenCalledWith({ _id: 1 }, { $set: { lastSeenAt: expect.any(Date) } });
  });
});
