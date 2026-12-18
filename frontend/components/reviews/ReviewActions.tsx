'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import type { Review } from '@/lib/reviews';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState } from '@/components/ErrorState';
import { StarInput } from './StarInput';

/**
 * HTL-23: the author can edit or delete their review; an admin can only delete it.
 * The backend checks ownership again, these buttons are just the UI.
 */
export function ReviewActions({ review, canEdit }: { review: Review; canEdit: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [rating, setRating] = useState(review.rating);
  const [comment, setComment] = useState(review.comment);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await apiClient(`/reviews/${review._id}`, { method: 'PATCH', body: { rating, comment: comment.trim() } });
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the review.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await apiClient(`/reviews/${review._id}`, { method: 'DELETE' });
      setConfirmOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete the review.');
      setConfirmOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 space-y-2">
      {error && <ErrorState message={error} />}
      {editing ? (
        <div className="space-y-2 rounded-md bg-gray-50 p-3">
          <StarInput value={rating} onChange={setRating} name={`rating-${review._id}`} />
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={1000}
            rows={3}
            aria-label="Comment"
            className="w-full rounded-md border border-gray-300 p-2 text-sm"
          />
          <div className="flex gap-2">
            <button type="button" onClick={save} disabled={busy} className="rounded-lg bg-blue-600 shadow-sm px-3 py-1 text-sm text-white disabled:opacity-50">
              {busy ? 'Saving...' : 'Save'}
            </button>
            <button type="button" onClick={() => setEditing(false)} disabled={busy} className="rounded-md border px-3 py-1 text-sm">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-3 text-xs">
          {canEdit && (
            <button type="button" onClick={() => setEditing(true)} className="text-blue-600 hover:underline">
              Edit
            </button>
          )}
          <button type="button" onClick={() => setConfirmOpen(true)} className="text-red-600 hover:underline">
            Delete
          </button>
        </div>
      )}
      <ConfirmDialog
        open={confirmOpen}
        title="Delete this review?"
        message="The review will be removed from the hotel page. This cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={remove}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
