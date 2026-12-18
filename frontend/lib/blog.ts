// Types and small helpers for the Blog module (BLG-01 to BLG-12).
// They mirror what the backend returns (backend/src/blog/post.mapper.ts and comment.mapper.ts).

export type PostStatus = 'DRAFT' | 'PUBLISHED';

export type Author = { id: string | null; name: string }; // id is null for "Deleted user" (ACC-12)

/** One post in a list (search, tag page, author page, my posts). */
export type PostSummary = {
  id: string;
  title: string;
  excerpt: string;
  author: Author;
  tags: string[];
  status: PostStatus;
  publishedAt: string | null;
  createdAt: string;
  likesCount: number;
  commentsCount: number;
};

export type PostImage = { id: string; url: string };

/** BLG-13 (optional): a public itinerary the author attached to the post. */
export type AttachedItinerary = { id: string; title: string; country: string; startDate: string; daysCount: number };

/** A full post (GET /posts/:id). */
export type Post = PostSummary & {
  body: string;
  images: PostImage[];
  isHidden: boolean;
  itinerary?: AttachedItinerary | null;
  updatedAt: string;
};

export type Comment = {
  id: string;
  postId: string;
  body: string;
  author: Author;
  isHidden: boolean;
  createdAt: string;
  updatedAt: string;
};

/** Same pagination shape for every list in the backend. */
export type Paginated<T> = { items: T[]; total: number; page: number; limit: number; pages: number };

/** GET /posts/:id also returns the viewer's like state and the first page of comments. */
export type PostPage = Post & { likedByMe: boolean; comments: Paginated<Comment> };

export type AuthorPage = {
  author: { id: string; name: string; joinedAt: string };
  posts: Paginated<PostSummary>;
  itineraries: { id: string; title: string }[];
};

// Limits from the requirements sheet (same values the backend enforces).
export const TITLE_MAX = 150; // not specified in the sheet, same assumption as the backend
export const BODY_MAX = 20000;
export const MAX_TAGS = 5; // BLG-08
export const TAG_MAX = 30; // BLG-08
export const COMMENT_MAX = 500; // BLG-05
export const REASON_MAX = 500; // GEN-09

/** Uploaded images are stored as "/api/uploads/<file>" on the backend, so we prefix the backend origin. */
export function imageSrc(url: string): string {
  const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';
  return new URL(url, api).toString();
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Reads ?page= safely (anything invalid becomes page 1). */
export function pageParam(value: string | string[] | undefined): number {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

export function firstParam(value: string | string[] | undefined): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return v?.trim() || undefined;
}