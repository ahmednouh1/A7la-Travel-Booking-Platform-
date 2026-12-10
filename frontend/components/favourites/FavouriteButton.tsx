'use client';

import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import type { FavouriteType } from '@/lib/favourites';

/** Heart toggle (bonus: favourites). The state flips at once and goes back if the request fails. */
export function FavouriteButton({ targetType, targetId, initial }: { targetType: FavouriteType; targetId: string; initial: boolean }) {
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    const next = !saved;
    setSaved(next);
    setBusy(true);
    setError(null);
    try {
      if (next) await apiClient('/favourites', { method: 'POST', body: { targetType, targetId } });
      else await apiClient(`/favourites/${targetType}/${targetId}`, { method: 'DELETE' });
    } catch (err) {
      setSaved(!next);
      setError(err instanceof ApiError ? err.message : 'Could not update favourites.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={saved}
        className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm disabled:opacity-60 ${
          saved ? 'border-rose-300 bg-rose-50 text-rose-700' : 'hover:bg-gray-50 dark:hover:bg-gray-800'
        }`}
      >
        <span aria-hidden="true">{saved ? '♥' : '♡'}</span>
        {saved ? 'Saved' : 'Save'}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
