import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PostsService } from './posts.service';
import { Like, LikeDocument } from './schemas/like.schema';

@Injectable()
export class LikesService {
  constructor(
    @InjectModel(Like.name) private readonly likeModel: Model<LikeDocument>,
    private readonly postsService: PostsService,
  ) {}

  // BLG-06: like once. The unique index decides, not a "find first" check,
  // so two fast clicks can never create two likes.
  async like(postId: string, userId: string) {
    await this.postsService.getPublicPostOrFail(postId);

    try {
      await this.likeModel.create({
        postId: new Types.ObjectId(postId),
        userId: new Types.ObjectId(userId),
      });
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        throw new ConflictException('You already liked this post (BLG-06)');
      }
      throw err;
    }

    const { likesCount } = await this.postsService.changeCounters(postId, 1, 0);
    return { liked: true, likesCount };
  }

  // BLG-06: remove my like. Only decrease the count if a like was really deleted.
  async unlike(postId: string, userId: string) {
    const result = await this.likeModel.deleteOne({
      postId: new Types.ObjectId(postId),
      userId: new Types.ObjectId(userId),
    });

    if (result.deletedCount === 0) {
      throw new NotFoundException('You have not liked this post');
    }

    const { likesCount } = await this.postsService.changeCounters(postId, -1, 0);
    return { liked: false, likesCount };
  }

  // For the post page: show whether the current user already liked it
  async isLikedBy(postId: string, userId?: string) {
    if (!userId) return false;
    const like = await this.likeModel.exists({
      postId: new Types.ObjectId(postId),
      userId: new Types.ObjectId(userId),
    });
    return !!like;
  }
}