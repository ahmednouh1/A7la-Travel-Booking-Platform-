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

// BLG-13: the attached itinerary, populated with only the fields the post page shows
export interface AttachedItineraryInfo {
  _id: Types.ObjectId;
  title: string;
  country: string;
  startDate: Date;
  isPublic: boolean;
  days?: unknown[];
}

export type PostWithAuthor = Omit<Post, 'authorId' | 'images' | 'itineraryId'> & {
  _id: Types.ObjectId;
  authorId: AuthorInfo | null;
  images: { _id: Types.ObjectId; url: string }[];
  itineraryId?: AttachedItineraryInfo | Types.ObjectId | null;
};

// BLG-13: only a still-public itinerary is shown (one made private later disappears from the post)
export function toAttachedItinerary(value: PostWithAuthor['itineraryId']) {
  if (!value || !('isPublic' in value) || !value.isPublic) return null;
  return {
    id: value._id.toString(),
    title: value.title,
    country: value.country,
    startDate: value.startDate,
    daysCount: Array.isArray(value.days) ? value.days.length : 0,
  };
}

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
    itinerary: toAttachedItinerary(post.itineraryId),
    updatedAt: post.updatedAt,
  };
}