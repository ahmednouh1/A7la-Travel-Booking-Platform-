'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { COMMENT_MAX, formatDate, type Comment, type Paginated, type PostPage } from '@/lib/blog';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState } from '@/components/ErrorState';
import { ReportButton } from '@/components/ReportButton';

type Me = { userId: string; role: string };

type Props = {
  postId: string;
  authorId: string | null;
  published: boolean;
  initialLikes: number;
  initialComments: Paginated<Comment>;
};

const message = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

/**
 * BLG-05 / BLG-06 / BLG-07: likes and comments. Client Component, because it reacts to clicks
 * and depends on who is logged in. The cached page gives the first render instantly; on mount
 * we load the fresh, personal data (likedByMe, current counts, comments) with the user's cookie.
 */
export function PostInteractions({ postId, authorId, published, initialLikes, initialComments }: Props) {
  const [me, setMe] = useState<Me | null>(null);
  const [liked, setLiked] = useState(false);
  const [likes, setLikes] = useState(initialLikes);
  const [comments, setComments] = useState<Comment[]>(initialComments.items);
  const [total, setTotal] = useState(initialComments.total);
  const [page, setPage] = useState(initialComments.page);
  const [pages, setPages] = useState(initialComments.pages);
  const [error, setError] = useState<string | null>(null);
  const [liking, setLiking] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiClient<Me>('/auth/me').catch(() => null), // 401 = guest
      apiClient<PostPage>(`/posts/${postId}`).catch(() => null),
    ]).then(([user, fresh]) => {
      if (cancelled) return;
      setMe(user);
      if (fresh) {
        setLiked(fresh.likedByMe);
        setLikes(fresh.likesCount);
        setComments(fresh.comments.items);
        setTotal(fresh.comments.total);
        setPage(fresh.comments.page);
        setPages(fresh.comments.pages);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [postId]);

  const isAuthor = !!me && me.userId === authorId;
  const loginHref = `/login?next=${encodeURIComponent(`/blog/${postId}`)}`;

  // BLG-06: one like per user. The backend enforces it (409); here we just follow its answer.
  async function toggleLike() {
    setLiking(true);
    setError(null);
    try {
      const result = await apiClient<{ liked: boolean; likesCount: number }>(`/posts/${postId}/like`, {
        method: liked ? 'DELETE' : 'POST',
      });
      setLiked(result.liked);
      setLikes(result.likesCount);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setLiked(true); // already liked in another tab
      else if (err instanceof ApiError && err.status === 404 && liked) setLiked(false);
      else setError(message(err, 'Could not update the like.'));
    } finally {
      setLiking(false);
    }
  }

  async function loadMore() {
    setLoadingMore(true);
    setError(null);
    try {
      const next = await apiClient<Paginated<Comment>>(`/posts/${postId}/comments?page=${page + 1}&limit=10`);
      setComments((current) => [...current, ...next.items]);
      setPage(next.page);
      setPages(next.pages);
      setTotal(next.total);
    } catch (err) {
      setError(message(err, 'Could not load more comments.'));
    } finally {
      setLoadingMore(false);
    }
  }

  if (!published) {
    return (
      <p className="rounded-md border border-dashed p-4 text-sm text-gray-500">
        Likes and comments are available once the post is published.
      </p>
    );
  }

  return (
    <section className="space-y-6 border-t pt-6">
      <div className="flex flex-wrap items-center gap-3">
        {me ? (
          <button
            type="button"
            onClick={toggleLike}
            disabled={liking}
            aria-pressed={liked}
            className={`rounded-full border px-4 py-1.5 text-sm disabled:opacity-50 ${
              liked ? 'border-red-300 bg-red-50 text-red-700' : 'border-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            {liked ? '♥ Liked' : '♡ Like'} · {likes}
          </button>
        ) : (
          <span className="text-sm text-gray-500">
            ♥ {likes} · <Link href={loginHref} className="text-blue-600 hover:underline">Log in</Link> to like and comment
          </span>
        )}
        {isAuthor && (
          <Link href={`/blog/${postId}/edit`} className="rounded-md border px-3 py-1.5 text-sm hover:bg-gray-100 dark:hover:bg-gray-800">
            Edit post
          </Link>
        )}
        {!isAuthor && (
          <span className="ml-auto">
            <ReportButton targetType="POST" targetId={postId} />
          </span>
        )}
      </div>

      {error && <ErrorState message={error} />}

      <div className="space-y-4">
        <h2 className="text-lg font-semibold">Comments ({total})</h2>

        {comments.length === 0 ? (
          <p className="text-sm text-gray-500">No comments yet.{me ? ' Be the first to comment.' : ''}</p>
        ) : (
          <ul className="space-y-3">
            {comments.map((comment) => (
              <CommentItem
                key={comment.id}
                comment={comment}
                mine={!!me && comment.author.id === me.userId}
                loggedIn={!!me}
                onChanged={(updated) => setComments((list) => list.map((c) => (c.id === updated.id ? updated : c)))}
                onDeleted={(id) => {
                  setComments((list) => list.filter((c) => c.id !== id));
                  setTotal((t) => t - 1);
                }}
              />
            ))}
          </ul>
        )}

        {page < pages && (
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="rounded-md border px-4 py-2 text-sm hover:bg-gray-100 disabled:opacity-50 dark:hover:bg-gray-800"
          >
            {loadingMore ? 'Loading...' : 'Show more comments'}
          </button>
        )}

        {me && (
          <CommentForm
            postId={postId}
            onCreated={(comment) => {
              setComments((list) => [...list, comment]); // oldest first, so a new comment goes last (BLG-05)
              setTotal((t) => t + 1);
            }}
          />
        )}
      </div>
    </section>
  );
}

function CommentForm({ postId, onCreated }: { postId: string; onCreated: (comment: Comment) => void }) {
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = body.trim();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!trimmed) return setError('Write something first.');
    setBusy(true);
    setError(null);
    try {
      const comment = await apiClient<Comment>(`/posts/${postId}/comments`, { method: 'POST', body: { body: trimmed } });
      onCreated(comment);
      setBody('');
    } catch (err) {
      setError(message(err, 'Could not post the comment.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <label htmlFor="new-comment" className="block text-sm font-medium">
        Add a comment
      </label>
      <textarea
        id="new-comment"
        value={body}
        onChange={(event) => setBody(event.target.value)}
        maxLength={COMMENT_MAX}
        rows={3}
        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
      />
      <div className="flex items-center justify-between">
        <span className="text-xs text-gray-500">
          {body.length}/{COMMENT_MAX}
        </span>
        <button
          type="submit"
          disabled={busy || !trimmed}
          className="rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {busy ? 'Posting...' : 'Post comment'}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </form>
  );
}

type CommentItemProps = {
  comment: Comment;
  mine: boolean;
  loggedIn: boolean;
  onChanged: (comment: Comment) => void;
  onDeleted: (id: string) => void;
};

// BLG-07: only the owner sees Edit / Delete (the backend also checks ownership: 403).
function CommentItem({ comment, mine, loggedIn, onChanged, onDeleted }: CommentItemProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const edited = comment.updatedAt !== comment.createdAt;

  async function save() {
    if (!draft.trim()) return setError('A comment cannot be empty.');
    setBusy(true);
    setError(null);
    try {
      const updated = await apiClient<Comment>(`/comments/${comment.id}`, { method: 'PATCH', body: { body: draft.trim() } });
      onChanged(updated);
      setEditing(false);
    } catch (err) {
      setError(message(err, 'Could not save the comment.'));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await apiClient(`/comments/${comment.id}`, { method: 'DELETE' });
      onDeleted(comment.id);
    } catch (err) {
      setError(message(err, 'Could not delete the comment.'));
      setBusy(false);
      setConfirmOpen(false);
    }
  }

  return (
    <li className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
        {comment.author.id ? (
          <Link href={`/authors/${comment.author.id}`} className="font-medium hover:underline">
            {comment.author.name}
          </Link>
        ) : (
          <span className="font-medium">{comment.author.name}</span>
        )}
        <span>· {formatDate(comment.createdAt)}</span>
        {edited && <span>(edited)</span>}
        {comment.isHidden && <span className="rounded bg-red-100 px-1.5 text-red-800">Hidden by an administrator</span>}
        <span className="ml-auto flex gap-3">
          {mine && !editing && (
            <>
              <button type="button" onClick={() => setEditing(true)} className="hover:underline">
                Edit
              </button>
              <button type="button" onClick={() => setConfirmOpen(true)} className="text-red-700 hover:underline">
                Delete
              </button>
            </>
          )}
          {!mine && loggedIn && <ReportButton targetType="COMMENT" targetId={comment.id} />}
        </span>
      </div>

      {editing ? (
        <div className="mt-2 space-y-2">
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={COMMENT_MAX}
            rows={3}
            aria-label="Edit comment"
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={save}
              disabled={busy}
              className="rounded-lg bg-blue-600 shadow-sm px-3 py-1.5 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Save'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setDraft(comment.body);
                setError(null);
              }}
              disabled={busy}
              className="rounded-md border px-3 py-1.5 text-sm"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-2 whitespace-pre-wrap text-sm">{comment.body}</p>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}

      <ConfirmDialog
        open={confirmOpen}
        title="Delete this comment?"
        message="The comment will be removed permanently."
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={remove}
        onCancel={() => setConfirmOpen(false)}
      />
    </li>
  );
}