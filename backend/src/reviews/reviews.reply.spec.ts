import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { ReviewsService } from './reviews.service';
import { Role } from '../common/role.enum';
import type { AuthUser } from '../common/auth-user.interface';

// HTL-26 (optional): hotel moderator replies to reviews
describe('ReviewsService replies (HTL-26)', () => {
  const hotelId = new Types.ObjectId();
  const authorId = new Types.ObjectId();
  const mod: AuthUser = {
    userId: new Types.ObjectId().toString(),
    role: Role.HOTEL_MOD,
    providerId: hotelId.toString(),
  } as AuthUser;

  function setup(review: Record<string, unknown> | null) {
    const doc = review && {
      ...review,
      save: jest.fn().mockResolvedValue(undefined),
    };
    const reviewModel = { findById: jest.fn().mockResolvedValue(doc) };
    const hotelModel = {
      findById: jest
        .fn()
        .mockReturnValue({
          select: () => ({
            lean: () => Promise.resolve({ name: 'Nile View' }),
          }),
        }),
    };
    const notifications = { create: jest.fn().mockResolvedValue(undefined) };
    const service = new ReviewsService(
      reviewModel as any,
      {} as any,
      hotelModel as any,
      notifications as any,
    );
    return { service, doc: doc as any, notifications };
  }

  const baseReview = () => ({
    _id: new Types.ObjectId(),
    hotelId,
    userId: authorId,
    hidden: false,
    reply: null,
  });

  it('lets the moderator of the hotel reply and notifies the guest once', async () => {
    const { service, doc, notifications } = setup(baseReview());
    await service.reply('id', mod, { text: 'Thank you!' });
    expect(doc.reply.text).toBe('Thank you!');
    expect(doc.save).toHaveBeenCalled();
    expect(notifications.create).toHaveBeenCalledWith(
      authorId.toString(),
      'REVIEW_REPLY',
      'Nile View replied to your review.',
    );

    notifications.create.mockClear();
    await service.reply('id', mod, { text: 'Edited reply' });
    expect(doc.reply.text).toBe('Edited reply');
    expect(notifications.create).not.toHaveBeenCalled();
  });

  it('refuses a moderator of another hotel', async () => {
    const { service } = setup(baseReview());
    const other = {
      ...mod,
      providerId: new Types.ObjectId().toString(),
    } as AuthUser;
    await expect(
      service.reply('id', other, { text: 'Hi' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refuses travelers and airline moderators', async () => {
    const { service } = setup(baseReview());
    const traveler = {
      userId: authorId.toString(),
      role: Role.USER,
    } as AuthUser;
    await expect(
      service.reply('id', traveler, { text: 'Hi' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const airline = { ...mod, role: Role.AIRLINE_MOD } as AuthUser;
    await expect(
      service.reply('id', airline, { text: 'Hi' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refuses hidden reviews and unknown reviews', async () => {
    await expect(
      setup({ ...baseReview(), hidden: true }).service.reply('id', mod, {
        text: 'Hi',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      setup(null).service.reply('id', mod, { text: 'Hi' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('deletes a reply, and 404s when there is none', async () => {
    const { service, doc } = setup({ ...baseReview(), reply: { text: 'x' } });
    await service.removeReply('id', mod);
    expect(doc.reply).toBeNull();
    await expect(service.removeReply('id', mod)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
