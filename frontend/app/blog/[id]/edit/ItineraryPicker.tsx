'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import type { AttachedItinerary } from '@/lib/blog';
import { ErrorState } from '@/components/ErrorState';

export type PickableItinerary = { _id: string; title: string; country: string; isPublic: boolean };

/**
 * BLG-13 (optional): attach one of my PUBLIC itineraries to this post, or remove it.
 * The backend checks again that the itinerary is mine and public.
 */
export function ItineraryPicker({
  postId,
  attached,
  itineraries,
}: {
  postId: string;
  attached: AttachedItinerary | null;
  itineraries: PickableItinerary[] | null;
}) {
  const router = useRouter();
  const publicOnes = (itineraries ?? []).filter((it) => it.isPublic);
  const privateCount = (itineraries ?? []).length - publicOnes.length;
  const [selected, setSelected] = useState(attached?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  async function save(itineraryId: string | null) {
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      await apiClient(`/posts/${postId}/itinerary`, { method: 'PATCH', body: { itineraryId } });
      setSaved(itineraryId ? 'Itinerary attached to the post.' : 'Itinerary removed from the post.');
      if (!itineraryId) setSelected('');
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update the itinerary.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="itinerary-picker-title" className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div>
        <h2 id="itinerary-picker-title" className="text-lg font-semibold">
          Itinerary
        </h2>
        <p className="text-sm text-gray-600">
          Attach one of your public itineraries so readers can follow the same trip.
        </p>
      </div>
      {error && <ErrorState message={error} />}
      {saved && (
        <p role="status" className="text-sm text-green-700">
          {saved}
        </p>
      )}
      {attached && (
        <p className="text-sm">
          Attached:{' '}
          <Link href={`/itineraries/public/${attached.id}`} className="font-medium text-blue-600 hover:underline">
            {attached.title}
          </Link>
        </p>
      )}
      {itineraries === null ? (
        <p className="text-sm text-gray-500">Your itineraries could not be loaded.</p>
      ) : publicOnes.length === 0 ? (
        <p className="text-sm text-gray-500">
          You have no public itineraries yet.{' '}
          {privateCount > 0 && 'Make one public on its page first. '}
          <Link href="/itineraries" className="text-blue-600 hover:underline">
            Go to my itineraries
          </Link>
        </p>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="post-itinerary" className="mb-1 block text-sm font-medium">
              Public itinerary
            </label>
            <select
              id="post-itinerary"
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="">Choose an itinerary</option>
              {publicOnes.map((it) => (
                <option key={it._id} value={it._id}>
                  {it.title} ({it.country})
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => save(selected)}
            disabled={busy || !selected || selected === attached?.id}
            className="rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            {busy ? 'Saving...' : 'Attach itinerary'}
          </button>
          {attached && (
            <button
              type="button"
              onClick={() => save(null)}
              disabled={busy}
              className="rounded-md border px-4 py-2 text-sm text-red-700 disabled:opacity-50"
            >
              Remove
            </button>
          )}
        </div>
      )}
      {privateCount > 0 && publicOnes.length > 0 && (
        <p className="text-xs text-gray-500">Private itineraries are not listed: readers could not open them.</p>
      )}
    </section>
  );
}
