import { Types } from 'mongoose';
import { sameId } from './same-id';

describe('sameId', () => {
  it('matches an id saved as text or as ObjectId', () => {
    const id = new Types.ObjectId().toString();
    const filter = sameId(id) as unknown as { $in: unknown[] };
    expect(filter.$in[0]).toBe(id);
    expect(filter.$in[1]).toBeInstanceOf(Types.ObjectId);
    expect(String(filter.$in[1])).toBe(id);
  });

  it('keeps a non-ObjectId value as text only', () => {
    expect(sameId('abc') as unknown).toEqual({ $in: ['abc'] });
  });
});
