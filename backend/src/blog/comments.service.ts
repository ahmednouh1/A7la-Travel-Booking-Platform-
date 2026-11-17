import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthUser } from '../common/auth-user.interface';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { Role } from '../common/role.enum';
import { CommentWithAuthor, toCommentResponse } from './comment.mapper';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';
import { AuthorInfo } from './post.mapper';
import { PostsService } from './posts.service';
import { Comment, CommentDocument } from './schemas/comment.schema';

const AUTHOR_FIELDS = 'firstName lastName status';

@Injectable()
export class CommentsService {
  constructor(
    @InjectModel(Comment.name) private readonly commentModel: Model<CommentDocument>,
    private readonly postsService: PostsService,
  ) {}

  // BLG-05: comment on a published post
  async create(postId: string, userId: string, dto: CreateCommentDto) {
    await this.postsService.getPublicPostOrFail(postId);

    const comment = await this.commentModel.create({
      postId: new Types.ObjectId(postId),
      authorId: new Types.ObjectId(userId),
      body: dto.body,
    });

    await this.postsService.changeCounters(postId, 0, 1);
    return this.getResponse(comment.id);
  }

  // BLG-02 / BLG-05: oldest first. Hidden comments only for their author or admin (GEN-10).
  async findForPost(postId: string, viewer: AuthUser | null, query: PaginationQueryDto) {
    const filter: Record<string, unknown> = { postId: new Types.ObjectId(postId) };

    if (viewer?.role !== Role.ADMIN) {
      const visible: Record<string, unknown>[] = [{ isHidden: false }];
      if (viewer) visible.push({ authorId: new Types.ObjectId(viewer.userId) });
      filter.$or = visible;
    }

    const { page, limit } = query;
    const [comments, total] = await Promise.all([
      this.commentModel
        .find(filter)
        .sort({ createdAt: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate<{ authorId: AuthorInfo }>('authorId', AUTHOR_FIELDS)
        .lean<CommentWithAuthor[]>(),
      this.commentModel.countDocuments(filter),
    ]);

    return {
      items: comments.map(toCommentResponse),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  // BLG-07: edit my comment
  async update(id: string, userId: string, dto: UpdateCommentDto) {
    const comment = await this.getOwnComment(id, userId);
    comment.body = dto.body;
    await comment.save();
    return this.getResponse(id);
  }

  // BLG-07: delete my comment
  async remove(id: string, userId: string) {
    const comment = await this.getOwnComment(id, userId);
    await this.deleteComment(comment);
    return { message: 'Comment deleted' };
  }

  // GEN-10: used by BlogModerationService (Ali's admin endpoints)
  async setHidden(id: string, hidden: boolean) {
    const result = await this.commentModel.updateOne({ _id: id }, { isHidden: hidden });
    if (result.matchedCount === 0) throw new NotFoundException('Comment not found');
  }

  async deleteAsAdmin(id: string) {
    const comment = await this.commentModel.findById(id);
    if (!comment) throw new NotFoundException('Comment not found');
    await this.deleteComment(comment);
  }

  // ---------- helpers ----------

  private async deleteComment(comment: CommentDocument) {
    await this.commentModel.deleteOne({ _id: comment._id });
    await this.postsService.changeCounters(comment.postId, 0, -1);
  }

  private async getOwnComment(id: string, userId: string) {
    const comment = await this.commentModel.findById(id);
    if (!comment) throw new NotFoundException('Comment not found');
    if (comment.authorId.toString() !== userId) {
      throw new ForbiddenException('You can only edit or delete your own comments (BLG-07)');
    }
    return comment;
  }

  private async getResponse(id: string) {
    const comment = await this.commentModel
      .findById(id)
      .populate<{ authorId: AuthorInfo }>('authorId', AUTHOR_FIELDS)
      .lean<CommentWithAuthor>();
    if (!comment) throw new NotFoundException('Comment not found');
    return toCommentResponse(comment);
  }
}