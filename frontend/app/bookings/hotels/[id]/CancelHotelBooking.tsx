'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { secondaryBtn } from '@/lib/hotels';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState } from '@/components/ErrorState';

export function CancelHotelBooking({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setLoading(true);
    setError(null);
    try {
      await apiClient(`/hotel-bookings/${bookingId}/cancel`, { method: 'POST' });
      setOpen(false);
      router.refresh();
    } catch (e) {
      setOpen(false);
      setError(e instanceof ApiError ? e.message : 'Could not cancel the booking.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${secondaryBtn} text-red-700`}>Cancel booking</button>
      {error && <div className="basis-full"><ErrorState message={error} /></div>}
      <ConfirmDialog
        open={open}
        destructive
        className="bg-white text-gray-900"
        highContrastActions
        loading={loading}
        title="Cancel this booking?"
        message="Your held rooms will be released. This cannot be undone."
        confirmLabel="Yes, cancel booking"
        cancelLabel="Keep booking"
        onConfirm={cancel}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
