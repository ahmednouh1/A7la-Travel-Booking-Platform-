'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiClient } from '@/lib/api.client';

export function MarkReadButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function markRead() {
    setBusy(true);
    setError('');
    try {
      await apiClient<unknown>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
      window.dispatchEvent(new Event('notifications:changed'));
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not mark as read.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shrink-0 text-right">
      <button
        type="button"
        onClick={markRead}
        disabled={busy}
        className="rounded-md border border-gray-300 px-3 py-1 text-xs hover:bg-gray-50 disabled:opacity-50"
      >
        {busy ? 'Saving...' : 'Mark as read'}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}