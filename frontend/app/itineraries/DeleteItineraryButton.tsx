'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';

export function DeleteItineraryButton({ itineraryId, title }: { itineraryId: string; title: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await apiClient(`/itineraries/${itineraryId}`, { method: 'DELETE' });
      setOpen(false);
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Could not delete this itinerary.');
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className="rounded-md border border-red-300 px-3 py-1 text-sm text-red-700 hover:bg-red-50"
      >
        Delete
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      <ConfirmDialog
        open={open}
        title="Delete this itinerary?"
        message={`"${title}" and its itinerary content will be permanently deleted.`}
        confirmLabel="Delete itinerary"
        destructive
        loading={busy}
        onConfirm={() => void remove()}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
