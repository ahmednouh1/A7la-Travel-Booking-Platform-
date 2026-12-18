'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/api.client';
import { ErrorState } from '@/components/ErrorState';
import { bookingPath, formatMoney, type PaymentResponse, type TestCard } from '@/lib/payment-types';

const POLL_MS = 3000;
const MAX_POLLS = 20;

export function ResultView({ initial }: { initial: PaymentResponse }) {
  const [payment, setPayment] = useState(initial);
  const [card, setCard] = useState<TestCard>('success');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [polls, setPolls] = useState(0);
  const paymentId = payment.paymentId;
  const waiting = payment.status === 'PENDING';

  useEffect(() => {
    if (!waiting || polls >= MAX_POLLS) return;
    const timer = setTimeout(async () => {
      try {
        const fresh = await apiClient<PaymentResponse>(`/payments/${encodeURIComponent(paymentId)}`);
        setPayment(fresh);
      } catch {
        // keep waiting, the next check will try again
      }
      setPolls((count) => count + 1);
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [waiting, polls, paymentId]);

  async function retry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const next = await apiClient<PaymentResponse>(`/payments/${encodeURIComponent(paymentId)}/retry`, {
        method: 'POST',
        body: { testCard: card },
      });
      setPayment(next);
      setPolls(0);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Retry failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const amount = formatMoney(payment.amount, payment.currency);
  const bookingLink = bookingPath(payment.bookingType, payment.bookingId);

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-3xl font-bold tracking-tight">Payment result</h1>

      {payment.status === 'SUCCEEDED' && (
        <section role="status" className="space-y-2 rounded-md border border-green-300 bg-green-50 p-4 text-sm">
          <h2 className="text-lg font-semibold">Payment received</h2>
          <p>We received {amount}. Your {payment.bookingType} booking is confirmed.</p>
          <Link href={bookingLink} className="inline-block text-blue-600 hover:underline">
            View my booking
          </Link>
        </section>
      )}

      {waiting && (
        <section role="status" className="space-y-2 rounded-md border border-blue-300 bg-blue-50 p-4 text-sm">
          <h2 className="text-lg font-semibold">Waiting for confirmation</h2>
          <p>
            {polls < MAX_POLLS
              ? 'Your payment is being confirmed. This page updates by itself.'
              : 'This is taking longer than usual. You can check again.'}
          </p>
          {polls >= MAX_POLLS && (
            <button
              type="button"
              onClick={() => setPolls(0)}
              className="rounded-md border border-blue-300 px-3 py-1 text-sm hover:bg-blue-100"
            >
              Check again
            </button>
          )}
        </section>
      )}

      {payment.status === 'FAILED' && (
        <section className="space-y-3 rounded-md border border-red-300 bg-red-50 p-4 text-sm">
          <h2 className="text-lg font-semibold">Payment failed</h2>
          <p>Your payment of {amount} did not go through. Your booking is not confirmed yet.</p>
          <p>You can try again until the booking hold expires.</p>
          {error && <ErrorState message={error} />}
          <form onSubmit={retry} className="space-y-3">
            <div>
              <label htmlFor="retry-card" className="block text-sm font-medium">
                Test card
              </label>
              <select
                id="retry-card"
                value={card}
                onChange={(event) => setCard(event.target.value as TestCard)}
                disabled={busy}
                className="mt-1 w-full rounded-md border border-gray-300 bg-white p-2 text-sm"
              >
                <option value="success">Visa test card (payment succeeds)</option>
                <option value="declined">Declined test card (payment fails)</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {busy ? 'Retrying...' : 'Try again'}
            </button>
          </form>
        </section>
      )}

      {payment.status === 'CANCELLED' && (
        <section className="space-y-2 rounded-md border border-gray-300 bg-gray-50 p-4 text-sm">
          <h2 className="text-lg font-semibold">Payment cancelled</h2>
          <p>This payment was cancelled, usually because the booking hold expired. Nothing was charged.</p>
          <Link href={bookingLink} className="inline-block text-blue-600 hover:underline">
            Back to my booking
          </Link>
        </section>
      )}
    </div>
  );
}