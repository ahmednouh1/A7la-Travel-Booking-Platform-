import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import type { AuthorPage, PostPage } from './blog';
import { SERVER_API_URL } from './api-url';

const API_URL = SERVER_API_URL; // server-only module

/**
 * Public data for the ISR pages (/blog/[id] and /authors/[id]).
 * 'use cache' stores the result on the Next.js server and reuses it for every visitor (ISR):
 * - cacheLife('minutes') refreshes it in the background every few minutes,
 * - cacheTag(...) lets us refresh one post right after its author edits it (app/blog/actions.ts).
 * No cookies are sent: a cached page is the same for everyone, so it only contains what a guest may see.
 */

/** A published post as a guest sees it, or null (draft, hidden, deleted or not found). */
export async function getPublicPost(id: string): Promise<PostPage | null> {
  'use cache';
  cacheLife('minutes');
  cacheTag(`post-${id}`);

  const response = await fetch(`${API_URL}/posts/${encodeURIComponent(id)}`);
  if (response.status === 404 || response.status === 400) return null;
  if (!response.ok) throw new Error(`Could not load the post (${response.status})`);
  return response.json();
}

/** The public author page, or null if the author does not exist or is deactivated. */
export async function getAuthorPage(id: string, page: number): Promise<AuthorPage | null> {
  'use cache';
  cacheLife('minutes');
  cacheTag(`author-${id}`);

  const response = await fetch(`${API_URL}/authors/${encodeURIComponent(id)}?page=${page}&limit=10`);
  if (response.status === 404 || response.status === 400) return null;
  if (!response.ok) throw new Error(`Could not load the author (${response.status})`);
  return response.json();
}