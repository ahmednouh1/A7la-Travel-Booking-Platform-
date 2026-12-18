'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiClient } from '@/lib/api.client';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState } from '@/components/ErrorState';

type CancelResponse = { refundAmount?: number; refund?: { status?: string; amount?: number; message?: string } | null };
const money = (value: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EGP' }).format(value);

export function FlightBookingActions({ bookingId, status, departed = false }: { bookingId: string; status: string; departed?: boolean }) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CancelResponse | null>(null);
  // a flight that already took off cannot be cancelled any more
  const canCancel = !departed && ['HELD', 'PENDING_PAYMENT', 'CONFIRMED'].includes(status);
  async function cancel() {
    setBusy(true); setError('');
    try {
      setResult(await apiClient<CancelResponse>('/flight-bookings/' + encodeURIComponent(bookingId) + '/cancel', { method: 'POST' }));
      setConfirmOpen(false); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Cancellation failed. Please try again.'); }
    finally { setBusy(false); }
  }
  return <div className="space-y-3">
    {error && <ErrorState message={error} />}
    {result && <section role="status" className="rounded-lg border border-green-300 bg-green-50 p-4 text-sm"><h2 className="font-semibold">Booking cancelled</h2><p className="mt-1">Refund amount: {money(result.refundAmount ?? result.refund?.amount ?? 0)} · Refund status: {result.refund?.status ?? ((result.refundAmount ?? 0) > 0 ? 'Processing' : 'Not eligible')}</p>{result.refund?.message && <p className="mt-1">{result.refund.message}</p>}</section>}
    {status === 'CONFIRMED' && <Link href={'/bookings/flights/' + bookingId + '/ticket'} className="inline-flex rounded-lg bg-blue-700 shadow-sm px-4 py-2 text-sm font-medium text-white">View e-ticket</Link>}
    {canCancel && <button onClick={() => setConfirmOpen(true)} className="rounded-md border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50">Cancel booking</button>}
    <ConfirmDialog open={confirmOpen} title="Cancel this flight booking?" message="This will cancel your booking and release its seats. Any refund follows the airline’s cancellation policy: the earlier you cancel, the more you get back." confirmLabel="Cancel booking" destructive loading={busy} onConfirm={cancel} onCancel={() => setConfirmOpen(false)} />
  </div>;
}
