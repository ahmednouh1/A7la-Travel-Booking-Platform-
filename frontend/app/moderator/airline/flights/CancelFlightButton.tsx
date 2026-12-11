'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { ConfirmDialog } from '@/components/ConfirmDialog';

// FLT-06: cancelling a flight always asks for confirmation first.
export function CancelFlightButton({ flightId, flightNumber }: { flightId: string; flightNumber: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      await apiClient(`/flights/${flightId}/cancel`, { method: 'POST' });
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not cancel the flight.');
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="text-red-600 hover:underline">
        Cancel
      </button>
      {error && <span className="ml-2 text-xs text-red-600">{error}</span>}
      <ConfirmDialog
        open={open}
        title={`Cancel flight ${flightNumber}?`}
        message="The flight will no longer appear in search and cannot be booked. This cannot be undone."
        confirmLabel="Cancel flight"
        cancelLabel="Keep flight"
        destructive
        loading={busy}
        onConfirm={cancel}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
