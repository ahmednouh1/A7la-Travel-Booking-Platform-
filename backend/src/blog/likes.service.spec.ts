import { ConflictException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { LikesService } from './likes.service';

const POST_ID = new Types.ObjectId().toString();
const USER_ID = new Types.ObjectId().toString();

describe('LikesService (BLG-06)', () => {
  let service: LikesService;
  let likeModel: { create: jest.Mock; deleteOne: jest.Mock; exists: jest.Mock };
  let postsService: { getPublicPostOrFail: jest.Mock; changeCounters: jest.Mock };

  beforeEach(() => {
    // Fake model + fake PostsService instead of a real database
    likeModel = { create: jest.fn(), deleteOne: jest.fn(), exists: jest.fn() };
    postsService = {
      getPublicPostOrFail: jest.fn().mockResolvedValue({}),
      changeCounters: jest.fn().mockResolvedValue({ likesCount: 1, commentsCount: 0 }),
    };
    service = new LikesService(likeModel as any, postsService as any);
  });

  it('likes a post and increases the count', async () => {
    likeModel.create.mockResolvedValue({});

    const result = await service.like(POST_ID, USER_ID);

    expect(result).toEqual({ liked: true, likesCount: 1 });
    expect(postsService.changeCounters).toHaveBeenCalledWith(POST_ID, 1, 0);
  });

  it('returns 409 on a second like and does not change the count', async () => {
    likeModel.create.mockRejectedValue({ code: 11000 }); // unique index {postId, userId}

    await expect(service.like(POST_ID, USER_ID)).rejects.toThrow(ConflictException);
    expect(postsService.changeCounters).not.toHaveBeenCalled();
  });

  it('cannot like a draft / hidden / missing post', async () => {
    postsService.getPublicPostOrFail.mockRejectedValue(new NotFoundException());

    await expect(service.like(POST_ID, USER_ID)).rejects.toThrow(NotFoundException);
    expect(likeModel.create).not.toHaveBeenCalled();
  });

  it('unlikes and decreases the count', async () => {
    likeModel.deleteOne.mockResolvedValue({ deletedCount: 1 });
    postsService.changeCounters.mockResolvedValue({ likesCount: 0, commentsCount: 0 });

    const result = await service.unlike(POST_ID, USER_ID);

    expect(result).toEqual({ liked: false, likesCount: 0 });
    expect(postsService.changeCounters).toHaveBeenCalledWith(POST_ID, -1, 0);
  });

  it('unlike without a like returns 404 and the count never goes negative', async () => {
    likeModel.deleteOne.mockResolvedValue({ deletedCount: 0 });

    await expect(service.unlike(POST_ID, USER_ID)).rejects.toThrow(NotFoundException);
    expect(postsService.changeCounters).not.toHaveBeenCalled();
  });

  it('a guest has never liked anything (no database call)', async () => {
    await expect(service.isLikedBy(POST_ID, undefined)).resolves.toBe(false);
    expect(likeModel.exists).not.toHaveBeenCalled();
  });
});