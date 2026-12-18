import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { UserStatus } from '../users/schemas/user.schema';
import { PostsService } from './posts.service';
import { PostStatus } from './schemas/post.schema';
import { toAttachedItinerary } from './post.mapper';

// BLG-13 (optional): attach an itinerary to a blog post
describe('PostsService.attachItinerary (BLG-13)', () => {
  const AUTHOR_ID = new Types.ObjectId();
  const POST_ID = new Types.ObjectId();
  const ITIN_ID = new Types.ObjectId();

  function setup(itinerary: Record<string, unknown> | null) {
    const postDoc = {
      _id: POST_ID,
      authorId: AUTHOR_ID,
      itineraryId: null as Types.ObjectId | null,
      save: jest.fn(),
    };
    const populated = {
      _id: POST_ID,
      authorId: {
        _id: AUTHOR_ID,
        firstName: 'Kero',
        lastName: 'B',
        status: UserStatus.ACTIVE,
      },
      title: 'Trip',
      body: 'Body',
      tags: [],
      images: [],
      status: PostStatus.PUBLISHED,
      isHidden: false,
      itineraryId: null,
    };
    const query = {
      populate: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue(populated),
    };
    const postModel = {
      findById: jest
        .fn()
        .mockResolvedValueOnce(postDoc) // getOwnPost
        .mockReturnValue(query), // getResponse
    };
    const itineraryModel = {
      findById: jest.fn(() => ({
        select: () => ({ lean: () => Promise.resolve(itinerary) }),
      })),
    };
    const connection = { model: jest.fn(() => itineraryModel) };
    const service = new PostsService(
      postModel as any,
      {} as any,
      {} as any,
      {} as any,
      connection as any,
      {} as any,
    );
    return { service, postDoc };
  }

  it('attaches my public itinerary', async () => {
    const { service, postDoc } = setup({ owner: AUTHOR_ID, isPublic: true });
    await service.attachItinerary(POST_ID.toString(), AUTHOR_ID.toString(), {
      itineraryId: ITIN_ID.toString(),
    });
    expect(postDoc.itineraryId?.toString()).toBe(ITIN_ID.toString());
    expect(postDoc.save).toHaveBeenCalled();
  });

  it("refuses someone else's itinerary", async () => {
    const { service } = setup({ owner: new Types.ObjectId(), isPublic: true });
    await expect(
      service.attachItinerary(POST_ID.toString(), AUTHOR_ID.toString(), {
        itineraryId: ITIN_ID.toString(),
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refuses a private itinerary', async () => {
    const { service } = setup({ owner: AUTHOR_ID, isPublic: false });
    await expect(
      service.attachItinerary(POST_ID.toString(), AUTHOR_ID.toString(), {
        itineraryId: ITIN_ID.toString(),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('404s an unknown itinerary', async () => {
    const { service } = setup(null);
    await expect(
      service.attachItinerary(POST_ID.toString(), AUTHOR_ID.toString(), {
        itineraryId: ITIN_ID.toString(),
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('detaches with null', async () => {
    const { service, postDoc } = setup(null);
    postDoc.itineraryId = ITIN_ID;
    await service.attachItinerary(POST_ID.toString(), AUTHOR_ID.toString(), {
      itineraryId: null,
    });
    expect(postDoc.itineraryId).toBeNull();
  });

  it('refuses to change a post that is not mine', async () => {
    const { service } = setup({ owner: AUTHOR_ID, isPublic: true });
    await expect(
      service.attachItinerary(
        POST_ID.toString(),
        new Types.ObjectId().toString(),
        { itineraryId: null },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('shows only a still-public itinerary on the post', () => {
    const base = {
      _id: ITIN_ID,
      title: 'Cairo',
      country: 'Egypt',
      startDate: new Date(),
      days: [{}, {}],
    };
    expect(toAttachedItinerary({ ...base, isPublic: true })).toMatchObject({
      title: 'Cairo',
      daysCount: 2,
    });
    expect(toAttachedItinerary({ ...base, isPublic: false })).toBeNull();
    expect(toAttachedItinerary(null)).toBeNull();
  });
});
