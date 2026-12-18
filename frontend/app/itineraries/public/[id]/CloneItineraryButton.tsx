'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';

type ClonedItinerary = { _id: string };

export function CloneItineraryButton({ itineraryId }: { itineraryId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);

  async function clone() {
    setBusy(true);
    setError(null);
    setNeedsLogin(false);
    try {
      const copy = await apiClient<ClonedItinerary>(`/itineraries/${itineraryId}/clone`, { method: 'POST' });
      router.push(`/itineraries/${copy._id}`);
    } catch (requestError) {
      if (requestError instanceof ApiError && (requestError.status === 401 || requestError.status === 403)) {
        setNeedsLogin(true);
        setError('Log in with a traveler account to clone this itinerary.');
      } else {
        setError(requestError instanceof ApiError ? requestError.message : 'Could not clone this itinerary.');
      }
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={busy}
        onClick={() => void clone()}
        className="rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm text-white disabled:opacity-50"
      >
        {busy ? 'Cloning...' : 'Clone itinerary'}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error} {needsLogin && <Link href="/login" className="font-medium underline">Log in</Link>}
        </p>
      )}
    </div>
  );
}
