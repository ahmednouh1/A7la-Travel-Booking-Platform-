'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import type { Itinerary } from '@/lib/itinerary-types';

const input = 'w-full rounded-md border px-3 py-2 text-sm';

export function CreateItineraryForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const created = await apiClient<Itinerary>('/itineraries', {
        method: 'POST',
        body: {
          title: String(form.get('title')).trim(),
          country: String(form.get('country')).trim(),
          startDate: String(form.get('startDate')),
        },
      });
      router.push(`/itineraries/${created._id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not create the itinerary.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <h2 className="font-semibold">New itinerary</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <input name="title" required maxLength={120} placeholder="Title" aria-label="Title" className={input} />
        <input name="country" required maxLength={80} placeholder="Country" aria-label="Country" className={input} />
        <input name="startDate" type="date" required aria-label="Start date" className={input} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <button disabled={busy} className="rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm text-white disabled:opacity-50">
        {busy ? 'Creating...' : 'Create itinerary'}
      </button>
    </form>
  );
}
