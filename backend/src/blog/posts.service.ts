import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { Role } from '../common/role.enum';
import type { AuthUser } from '../common/auth-user.interface';
import { UserStatus } from '../users/schemas/user.schema';
import { UploadService } from '../uploads/upload.service';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { AuthorInfo, PostWithAuthor, toPostResponse, toPostSummary } from './post.mapper';
import { Comment, CommentDocument } from './schemas/comment.schema';
import { Like, LikeDocument } from './schemas/like.schema';
import { Post, PostDocument, PostStatus } from './schemas/post.schema';

const AUTHOR_FIELDS = 'firstName lastName status createdAt';

@Injectable()
export class PostsService {
  constructor(
    @InjectModel(Post.name) private readonly postModel: Model<PostDocument>,
    @InjectModel(Comment.name) private readonly commentModel: Model<CommentDocument>,
    @InjectModel(Like.name) private readonly likeModel: Model<LikeDocument>,
    @InjectConnection() private readonly connection: Connection,
    private readonly uploadService: UploadService,
  ) {}

  // BLG-01: create as Draft (default) or Published
  async create(authorId: string, dto: CreatePostDto) {
    const status = dto.status ?? PostStatus.DRAFT;
    const post = await this.postModel.create({
      authorId: new Types.ObjectId(authorId),
      title: dto.title,
      body: dto.body,
      tags: dto.tags ?? [],
      status,
      publishedAt: status === PostStatus.PUBLISHED ? new Date() : null,
    });
    return this.getResponse(post.id);
  }

  // BLG-02: one post. Drafts / hidden / deactivated-author posts only for author or admin.
  async findOne(id: string, viewer: AuthUser | null) {
    const post = await this.findWithAuthor(id);
    if (!post || (!this.isPublic(post) && !this.isAuthorOrAdmin(post, viewer))) {
      throw new NotFoundException('Post not found'); // 404, not 403: don't reveal that a draft exists
    }
    return toPostResponse(post);
  }

  // BLG-03: my posts, including drafts, newest first
  findMine(userId: string, query: PaginationQueryDto) {
    return this.paginate({ authorId: new Types.ObjectId(userId) }, { createdAt: -1 }, query);
  }

  // BLG-04 + BLG-08: author edits title, body, tags, status
  async update(id: string, userId: string, dto: UpdatePostDto) {
    const post = await this.getOwnPost(id, userId);

    if (dto.title !== undefined) post.title = dto.title;
    if (dto.body !== undefined) post.body = dto.body;
    if (dto.tags !== undefined) post.tags = dto.tags;
    if (dto.status !== undefined) {
      post.status = dto.status;
      if (dto.status === PostStatus.PUBLISHED && !post.publishedAt) {
        post.publishedAt = new Date(); // first time it is published
      }
    }

    await post.save();
    return this.getResponse(id);
  }

  // BLG-04: author deletes the post with its comments, likes and images
  async remove(id: string, userId: string) {
    const post = await this.getOwnPost(id, userId);
    await this.deletePostAndChildren(post);
    return { message: 'Post deleted' };
  }

  // ---------- helpers (reused by search, tags, author page later) ----------

  async paginate(
    filter: Record<string, unknown>,
    sort: Record<string, 1 | -1>,
    query: PaginationQueryDto,
  ) {
    const { page, limit } = query;
    const [posts, total] = await Promise.all([
      this.postModel
        .find(filter)
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate<{ authorId: AuthorInfo }>('authorId', AUTHOR_FIELDS)
        .lean<PostWithAuthor[]>(),
      this.postModel.countDocuments(filter),
    ]);
    return {
      items: posts.map(toPostSummary),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  private findWithAuthor(id: string) {
    return this.postModel
      .findById(id)
      .populate<{ authorId: AuthorInfo }>('authorId', AUTHOR_FIELDS)
      .lean<PostWithAuthor>();
  }

  private async getResponse(id: string) {
    const post = await this.findWithAuthor(id);
    if (!post) throw new NotFoundException('Post not found');
    return toPostResponse(post);
  }

  private isPublic(post: PostWithAuthor) {
    return (
      post.status === PostStatus.PUBLISHED &&
      !post.isHidden &&
      post.authorId?.status !== UserStatus.DEACTIVATED
    );
  }

  private isAuthorOrAdmin(post: PostWithAuthor, viewer: AuthUser | null) {
    if (!viewer) return false;
    return viewer.role === Role.ADMIN || post.authorId?._id.toString() === viewer.userId;
  }

  private async getOwnPost(id: string, userId: string) {
    const post = await this.postModel.findById(id);
    if (!post) throw new NotFoundException('Post not found');
    if (post.authorId.toString() !== userId) {
      throw new ForbiddenException('You can only edit or delete your own posts (BLG-04)');
    }
    return post;
  }

  // One transaction: either everything is deleted or nothing is
  private async deletePostAndChildren(post: PostDocument) {
    const session = await this.connection.startSession();
    try {
      await session.withTransaction(async () => {
        await this.commentModel.deleteMany({ postId: post._id }, { session });
        await this.likeModel.deleteMany({ postId: post._id }, { session });
        await this.postModel.deleteOne({ _id: post._id }, { session });
      });
    } finally {
      await session.endSession();
    }
    // Files can't be rolled back, so delete them only after the database succeeded
    await Promise.all(post.images.map((img) => this.uploadService.remove(img.url)));
  }
}