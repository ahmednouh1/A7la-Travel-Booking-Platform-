'use server';

import { updateTag } from 'next/cache';

/**
 * Called after the author creates, edits or deletes a post, or changes its images.
 * The backend already saved the change; this only expires Next.js's cached copies
 * (the ISR post page and author page), so the next visit shows the new version right away.
 */
export async function refreshPostCache(postId: string, authorId?: string | null) {
  updateTag(`post-${postId}`);
  if (authorId) updateTag(`author-${authorId}`);
}