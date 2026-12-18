'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { formatDate, type Review } from '@/lib/reviews';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState } from '@/components/ErrorState';

/**
 * HTL-26 (optional): the hotel moderator writes, edits or deletes the hotel's public reply to a review.
 * The backend checks again that this moderator manages the reviewed hotel.
 */
export function ReplyControls({ review }: { review: Review }) {
  const router = useRouter();
  const [existing, setExisting] = useState(review.reply ?? null);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(existing?.text ?? '');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!text.trim()) {
      setError('Write a reply first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const saved = await apiClient<Review>(`/reviews/${review._id}/reply`, { method: 'POST', body: { text: text.trim() } });
      setExisting(saved.reply ?? { text: text.trim(), repliedAt: new Date().toISOString() });
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the reply.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await apiClient(`/reviews/${review._id}/reply`, { method: 'DELETE' });
      setConfirmOpen(false);
      setExisting(null);
      setText('');
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete the reply.');
      setConfirmOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-2">
      {error && <ErrorState message={error} />}
      {!existing && !editing ? (
        <button type="button" onClick={() => setEditing(true)} className="text-sm font-medium text-blue-700 hover:underline">
          Reply to this review
        </button>
      ) : existing && !editing ? (
        <div className="rounded-md border-l-4 border-blue-500 bg-blue-50 px-3 py-2 text-sm text-gray-800">
          <p className="font-medium text-blue-800">
            Your reply <span className="font-normal text-gray-500">· {formatDate(existing.repliedAt)}</span>
          </p>
          <p className="mt-1 whitespace-pre-line">{existing.text}</p>
          <div className="mt-2 flex gap-3 text-xs">
            <button type="button" onClick={() => setEditing(true)} className="text-blue-700 hover:underline">
              Edit reply
            </button>
            <button type="button" onClick={() => setConfirmOpen(true)} className="text-red-600 hover:underline">
              Delete reply
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2 rounded-md bg-gray-50 p-3">
          <label htmlFor={`reply-${review._id}`} className="block text-sm font-medium text-gray-800">
            {existing ? 'Edit your reply' : 'Reply as the hotel'}
          </label>
          <textarea
            id={`reply-${review._id}`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            rows={3}
            placeholder="Thank the guest or answer their feedback. Your reply is public."
            className="w-full rounded-md border border-gray-300 bg-white p-2 text-sm text-gray-900"
          />
          <div className="flex gap-2">
            <button type="button" onClick={save} disabled={busy} className="rounded-lg bg-blue-600 shadow-sm px-3 py-1 text-sm text-white disabled:opacity-50">
              {busy ? 'Saving...' : existing ? 'Save reply' : 'Post reply'}
            </button>
            <button type="button" onClick={() => { setText(existing?.text ?? ''); setEditing(false); }} disabled={busy} className="rounded-md border px-3 py-1 text-sm text-gray-800">
              Cancel
            </button>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirmOpen}
        title="Delete your reply?"
        message="The reply will be removed from the hotel page."
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={remove}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
