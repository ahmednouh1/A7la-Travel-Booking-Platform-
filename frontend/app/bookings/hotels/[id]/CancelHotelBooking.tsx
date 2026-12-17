'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { hotelRefundPreview, money, secondaryBtn } from '@/lib/hotels';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState } from '@/components/ErrorState';

type Props = { bookingId: string; confirmed?: boolean; totalPrice?: number; checkIn?: string };

export function CancelHotelBooking({ bookingId, confirmed = false, totalPrice = 0, checkIn }: Props) {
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

  // CONFIRMED: refund by days before check-in; nothing to cancel once the stay has started
  const refund = confirmed && checkIn ? hotelRefundPreview(totalPrice, checkIn) : null;
  if (refund?.started) return null;
  const message = refund
    ? refund.percent > 0
      ? `You will get a ${refund.percent}% refund (${money(refund.amount)}) to your card. This cannot be undone.`
      : 'Check-in is less than 1 day away, so there is no refund. This cannot be undone.'
    : 'Your held rooms will be released. This cannot be undone.';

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
        message={message}
        confirmLabel="Yes, cancel booking"
        cancelLabel="Keep booking"
        onConfirm={cancel}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
