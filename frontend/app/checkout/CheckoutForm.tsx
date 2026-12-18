'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { apiClient } from '@/lib/api.client';
import { ErrorState } from '@/components/ErrorState';
import type { AcceptResponse, BookingType, PaymentResponse, TestCard } from '@/lib/payment-types';

type Props = { type: BookingType; bookingId: string; alreadyAccepted: boolean };

export function CheckoutForm({ type, bookingId, alreadyAccepted }: Props) {
  const router = useRouter();
  const [accepted, setAccepted] = useState(alreadyAccepted);
  const [card, setCard] = useState<TestCard>('success');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accepted) {
      setError('You must accept the policies before paying.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (!alreadyAccepted) {
        await apiClient<AcceptResponse>(
          `/bookings/${type}/${encodeURIComponent(bookingId)}/accept-policies`,
          { method: 'POST' },
        );
      }
      const payment = await apiClient<PaymentResponse>('/payments', {
        method: 'POST',
        body: { bookingType: type, bookingId, testCard: card },
      });
      router.push(`/checkout/result?paymentId=${encodeURIComponent(payment.paymentId)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Payment could not be started. Please try again.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={pay} className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <h2 className="text-lg font-semibold">Payment</h2>
      {error && <ErrorState message={error} />}
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={accepted}
          disabled={alreadyAccepted || busy}
          onChange={(event) => setAccepted(event.target.checked)}
          className="mt-1"
        />
        <span>I have read and accept the policies above.</span>
      </label>
      <div>
        <label htmlFor="test-card" className="block text-sm font-medium">
          Test card
        </label>
        <select
          id="test-card"
          value={card}
          onChange={(event) => setCard(event.target.value as TestCard)}
          disabled={busy}
          className="mt-1 w-full rounded-md border border-gray-300 p-2 text-sm"
        >
          <option value="success">Visa test card (payment succeeds)</option>
          <option value="declined">Declined test card (payment fails)</option>
        </select>
        <p className="mt-1 text-xs text-gray-500">Stripe test mode: no real card is charged.</p>
      </div>
      <button
        type="submit"
        disabled={busy || !accepted}
        className="rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {busy ? 'Processing...' : 'Accept and pay'}
      </button>
    </form>
  );
}