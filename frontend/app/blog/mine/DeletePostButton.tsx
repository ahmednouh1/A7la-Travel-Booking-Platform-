'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { refreshPostCache } from '../actions';

// BLG-04: delete my post, always after a confirmation (GEN-03).
export function DeletePostButton({ postId, authorId, title }: { postId: string; authorId: string; title: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await apiClient(`/posts/${postId}`, { method: 'DELETE' }); // backend also deletes its comments, likes and images
      await refreshPostCache(postId, authorId);
      setOpen(false);
      router.refresh(); // re-render the server list without the deleted post
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete the post.');
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="text-sm text-red-700 hover:underline">
        Delete
      </button>
      {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
      <ConfirmDialog
        open={open}
        title="Delete this post?"
        message={`"${title}" will be deleted permanently, together with its comments, likes and images.`}
        confirmLabel="Delete post"
        destructive
        loading={busy}
        onConfirm={remove}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}