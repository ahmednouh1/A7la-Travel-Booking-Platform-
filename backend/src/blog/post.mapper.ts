import { Types } from 'mongoose';
import { UserStatus } from '../users/schemas/user.schema';
import { EXCERPT_LENGTH } from './blog.constants';
import { Post } from './schemas/post.schema';

// Only the author fields we load (never email/password)
export interface AuthorInfo {
  _id: Types.ObjectId;
  firstName: string;
  lastName: string;
  status: UserStatus;
  createdAt?: Date;
}

export type PostWithAuthor = Omit<Post, 'authorId' | 'images'> & {
  _id: Types.ObjectId;
  authorId: AuthorInfo | null;
  images: { _id: Types.ObjectId; url: string }[];
};

// ACC-12: deactivated authors are shown as "Deleted user"
export function toAuthor(author: AuthorInfo | null) {
  if (!author || author.status === UserStatus.DEACTIVATED) {
    return { id: null, name: 'Deleted user' };
  }
  return { id: author._id.toString(), name: `${author.firstName} ${author.lastName}` };
}

// Short version for lists and search (BLG-03, BLG-09)
export function toPostSummary(post: PostWithAuthor) {
  const excerpt =
    post.body.length > EXCERPT_LENGTH ? `${post.body.slice(0, EXCERPT_LENGTH)}…` : post.body;

  return {
    id: post._id.toString(),
    title: post.title,
    excerpt,
    author: toAuthor(post.authorId),
    tags: post.tags,
    status: post.status,
    publishedAt: post.publishedAt,
    createdAt: post.createdAt,
    likesCount: post.likesCount,
    commentsCount: post.commentsCount,
  };
}

// Full version for the post page (BLG-02)
export function toPostResponse(post: PostWithAuthor) {
  return {
    ...toPostSummary(post),
    body: post.body,
    images: post.images.map((img) => ({ id: img._id.toString(), url: img.url })),
    isHidden: post.isHidden,
    updatedAt: post.updatedAt,
  };
}