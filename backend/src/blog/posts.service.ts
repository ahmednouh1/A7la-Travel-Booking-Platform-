import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import { PaginationQueryDto } from '../common/pagination-query.dto';
import { Role } from '../common/role.enum';
import type { AuthUser } from '../common/auth-user.interface';
import { User, UserDocument, UserStatus } from '../users/schemas/user.schema';
import { UploadService } from '../uploads/upload.service';
import { MAX_IMAGES_PER_ITEM } from '../uploads/upload.constants';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { SearchPostsDto } from './dto/search-posts.dto';
import { AttachItineraryDto } from './dto/attach-itinerary.dto';
import { AuthorInfo, PostWithAuthor, toPostResponse, toPostSummary } from './post.mapper';
import { Comment, CommentDocument } from './schemas/comment.schema';
import { Like, LikeDocument } from './schemas/like.schema';
import { Post, PostDocument, PostStatus } from './schemas/post.schema';

const AUTHOR_FIELDS = 'firstName lastName status createdAt';

// Makes user input safe inside a RegExp: "a.*b" is searched literally, not as a pattern
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

@Injectable()
export class PostsService {
  constructor(
    @InjectModel(Post.name) private readonly postModel: Model<PostDocument>,
    @InjectModel(Comment.name) private readonly commentModel: Model<CommentDocument>,
    @InjectModel(Like.name) private readonly likeModel: Model<LikeDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectConnection() private readonly connection: Connection,
    private readonly uploadService: UploadService,
  ) {}

  // ---------------------------------------------------------------
  // BLG-01: create as Draft (default) or Published
  // ---------------------------------------------------------------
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

  // ---------------------------------------------------------------
  // BLG-02: one post. Drafts / hidden / deactivated-author posts only for author or admin.
  // ---------------------------------------------------------------
  async findOne(id: string, viewer: AuthUser | null) {
    const post = await this.findWithAuthor(id);
    if (!post || (!this.isPublic(post) && !this.isAuthorOrAdmin(post, viewer))) {
      throw new NotFoundException('Post not found'); // 404, not 403: don't reveal that a draft exists
    }
    return toPostResponse(post);
  }

  // ---------------------------------------------------------------
  // BLG-03: my posts, including drafts, newest first
  // ---------------------------------------------------------------
  findMine(userId: string, query: PaginationQueryDto) {
    return this.paginate({ authorId: new Types.ObjectId(userId) }, { createdAt: -1 }, query);
  }

  // ---------------------------------------------------------------
  // BLG-02 + BLG-09: public list, optional keyword + tag, ordered by interaction score
  // ---------------------------------------------------------------
  async search(dto: SearchPostsDto) {
    const filter: Record<string, unknown> = await this.publicFilter();

    if (dto.tag) {
      filter.tags = dto.tag;
    }

    if (dto.q) {
      const pattern = escapeRegex(dto.q);
      const regex = new RegExp(pattern, 'i');

      // Step 1: authors whose full name matches ("youssef tes" also matches)
      const authorIds = await this.userModel
        .find({
          $expr: {
            $regexMatch: {
              input: { $concat: ['$firstName', ' ', '$lastName'] },
              regex: pattern,
              options: 'i',
            },
          },
        })
        .distinct('_id');

      // Step 2: posts where title OR a tag OR the author matches
      filter.$or = [{ title: regex }, { tags: regex }, { authorId: { $in: authorIds } }];
    }

    // BLG-09: likes + comments descending, newest first as tie-breaker
    return this.paginate(filter, { score: -1, publishedAt: -1 }, dto);
  }

  // ---------------------------------------------------------------
  // BLG-12: public author page
  // ---------------------------------------------------------------
  async getAuthorPage(authorId: string, query: PaginationQueryDto) {
    const author = await this.userModel
      .findById(authorId)
      .select('firstName lastName status createdAt')
      .lean<AuthorInfo>();

    if (!author || author.status === UserStatus.DEACTIVATED) {
      throw new NotFoundException('Author not found'); // ACC-12
    }

    const posts = await this.paginate(
      { authorId: author._id, status: PostStatus.PUBLISHED, isHidden: false },
      { publishedAt: -1 },
      query,
    );
        // BLG-12 + ITN-20: the author's public itineraries.
    // Looked up by model name (like attachItinerary) so blog does not import the itineraries module.
    const itineraries = await this.connection
      .model('Itinerary')
      // owner is saved as a text id by the itineraries module, so match both forms
      .find({ owner: { $in: [author._id, author._id.toString()] }, isPublic: true })
      .select('title')
      .sort({ updatedAt: -1 })
      .lean<{ _id: Types.ObjectId; title: string }[]>();

    return {
      author: {
        id: author._id.toString(),
        name: `${author.firstName} ${author.lastName}`,
        joinedAt: author.createdAt,
      },
      posts,
      itineraries: itineraries.map((it) => ({ id: it._id.toString(), title: it.title })),
    };
  }

  // ---------------------------------------------------------------
  // BLG-04 + BLG-08: author edits title, body, tags, status
  // ---------------------------------------------------------------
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

  // ---------------------------------------------------------------
  // BLG-13 (optional): attach one of my PUBLIC itineraries to my post, or detach it (null).
  // Public only, because the post is public: readers must be able to open the itinerary.
  // ---------------------------------------------------------------
  async attachItinerary(id: string, userId: string, dto: AttachItineraryDto) {
    const post = await this.getOwnPost(id, userId);

    if (dto.itineraryId === null) {
      post.itineraryId = null;
    } else {
      const itinerary = await this.connection
        .model('Itinerary')
        .findById(dto.itineraryId)
        .select('owner isPublic')
        .lean<{ owner: Types.ObjectId; isPublic: boolean } | null>();
      if (!itinerary) throw new NotFoundException('Itinerary not found');
      if (itinerary.owner.toString() !== userId) {
        throw new ForbiddenException('You can only attach your own itineraries (BLG-13)');
      }
      if (!itinerary.isPublic) {
        throw new BadRequestException('Make the itinerary public first, so readers of the post can open it (BLG-13)');
      }
      post.itineraryId = new Types.ObjectId(dto.itineraryId);
    }

    await post.save();
    return this.getResponse(id);
  }

  // ---------------------------------------------------------------
  // BLG-04: author deletes the post with its comments, likes and images
  // ---------------------------------------------------------------
  async remove(id: string, userId: string) {
    const post = await this.getOwnPost(id, userId);
    await this.deletePostAndChildren(post);
    return { message: 'Post deleted' };
  }

  // ---------------------------------------------------------------
  // BLG-10 + GEN-08: author adds an image (JPG/PNG, max 5 MB, max 5 per post)
  // ---------------------------------------------------------------
  async addImage(id: string, userId: string, file: Express.Multer.File) {
    const post = await this.getOwnPost(id, userId);
    if (post.images.length >= MAX_IMAGES_PER_ITEM) {
      throw new BadRequestException(`A post can have at most ${MAX_IMAGES_PER_ITEM} images (GEN-08)`);
    }

    const { url } = await this.uploadService.save(file); // validates type + size

    // Only push if the 5th slot is still empty: safe even if two uploads arrive at the same time
    const result = await this.postModel.updateOne(
      { _id: post._id, [`images.${MAX_IMAGES_PER_ITEM - 1}`]: { $exists: false } },
      { $push: { images: { url } } },
    );

    if (result.modifiedCount === 0) {
      await this.uploadService.remove(url); // don't leave an orphan file
      throw new BadRequestException(`A post can have at most ${MAX_IMAGES_PER_ITEM} images (GEN-08)`);
    }

    return this.getResponse(id);
  }

  // ---------------------------------------------------------------
  // BLG-10: author removes an image
  // ---------------------------------------------------------------
  async removeImage(id: string, userId: string, imageId: string) {
    const post = await this.getOwnPost(id, userId);
    const image = post.images.id(imageId);
    if (!image) throw new NotFoundException('Image not found');

    await this.postModel.updateOne({ _id: post._id }, { $pull: { images: { _id: image._id } } });
    await this.uploadService.remove(image.url); // after the database update succeeded

    return this.getResponse(id);
  }

  // ---------------------------------------------------------------
  // GEN-10: used by BlogModerationService (Ali's admin endpoints)
  // ---------------------------------------------------------------
  async setHidden(id: string, hidden: boolean) {
    const result = await this.postModel.updateOne({ _id: id }, { isHidden: hidden });
    if (result.matchedCount === 0) throw new NotFoundException('Post not found');
  }

  async deleteAsAdmin(id: string) {
    const post = await this.postModel.findById(id);
    if (!post) throw new NotFoundException('Post not found');
    await this.deletePostAndChildren(post);
  }

  // ---------------------------------------------------------------
  // Used by comments + likes: the post must be public (published, not hidden, author active)
  // ---------------------------------------------------------------
  async getPublicPostOrFail(id: string) {
    const post = await this.findWithAuthor(id);
    if (!post || !this.isPublic(post)) {
      throw new NotFoundException('Post not found');
    }
    return post;
  }

  // Keeps likesCount, commentsCount and score (= likes + comments, BLG-09) in sync.
  // $inc is atomic: two users liking at the same moment both get counted.
  async changeCounters(postId: string | Types.ObjectId, likes: number, comments: number) {
    await this.postModel.updateOne(
      { _id: postId },
      { $inc: { likesCount: likes, commentsCount: comments, score: likes + comments } },
    );
    const post = await this.postModel.findById(postId).select('likesCount commentsCount').lean();
    return { likesCount: post?.likesCount ?? 0, commentsCount: post?.commentsCount ?? 0 };
  }

  // ===============================================================
  // Helpers
  // ===============================================================

  // Shared pagination for every list (GEN-05). Same response shape as the rest of the team.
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

  // Published, not hidden, author not deactivated (ACC-12)
  private async publicFilter(): Promise<Record<string, unknown>> {
    const deactivatedIds = await this.userModel
      .find({ status: UserStatus.DEACTIVATED })
      .distinct('_id');

    return {
      status: PostStatus.PUBLISHED,
      isHidden: false,
      authorId: { $nin: deactivatedIds },
    };
  }

  private findWithAuthor(id: string) {
    return this.postModel
      .findById(id)
      .populate<{ authorId: AuthorInfo }>('authorId', AUTHOR_FIELDS)
      .populate({ path: 'itineraryId', select: 'title country startDate isPublic days._id' }) // BLG-13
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
      throw new ForbiddenException('You can only change your own posts (BLG-04, BLG-10)');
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