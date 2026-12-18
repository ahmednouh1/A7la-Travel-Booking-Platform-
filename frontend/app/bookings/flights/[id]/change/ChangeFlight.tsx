'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import type { PaymentResponse, TestCard } from '@/lib/payment-types';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState } from '@/components/ErrorState';

type FlightSummary = {
  flightId: string;
  flightNumber: string;
  departureAirportCode: string;
  arrivalAirportCode: string;
  departureAt: string;
  arrivalAt: string;
};
type Option = FlightSummary & { cabinId: string; unitPrice: number; availableSeats: number; newTotal: number; priceDifference: number };
type Pending = { changeId: string; flightId: string; amountDue: number; expiresAt: string };
export type ChangeOptions = {
  bookingId: string;
  bookingReference: string;
  cabin: string;
  passengerCount: number;
  currentTotal: number;
  currentFlight: FlightSummary;
  pendingChange: Pending | null;
  options: Option[];
};
type ChangeResult =
  | { status: 'CHANGED'; message: string; priceDifference: number }
  | { status: 'PAYMENT_REQUIRED'; message: string; amountDue: number; changeId: string; expiresAt: string };

const egp = (n: number) => new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP' }).format(n);
const when = (iso: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function difference(n: number) {
  if (n > 0) return <span className="font-semibold text-amber-800">+{egp(n)} to pay</span>;
  if (n < 0) return <span className="font-semibold text-green-700">{egp(-n)} refunded</span>;
  return <span className="font-semibold text-gray-700">Same price</span>;
}

/** FLT-27 (optional): pick a new flight; pay the difference if it costs more. The backend checks every rule again. */
export function ChangeFlight({ initial }: { initial: ChangeOptions }) {
  const [chosen, setChosen] = useState<Option | null>(null);
  const [pending, setPending] = useState<Pending | null>(initial.pendingChange);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [card, setCard] = useState<TestCard>('success');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [pending]);

  async function change() {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    try {
      const result = await apiClient<ChangeResult>(`/flight-bookings/${initial.bookingId}/change-flight`, {
        method: 'PATCH',
        body: { flightId: chosen.flightId },
      });
      if (result.status === 'CHANGED') setDone(result.message);
      else setPending({ changeId: result.changeId, flightId: chosen.flightId, amountDue: result.amountDue, expiresAt: result.expiresAt });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The flight could not be changed.');
    } finally {
      setBusy(false);
      setChosen(null);
    }
  }

  async function pay() {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      const payment = await apiClient<PaymentResponse>('/payments/flight-change', {
        method: 'POST',
        body: { bookingId: initial.bookingId, testCard: card },
      });
      // The Stripe webhook completes the change: wait for the booking to move to the new flight
      for (let i = 0; i < 20; i += 1) {
        await sleep(1500);
        const p = await apiClient<PaymentResponse>(`/payments/${payment.paymentId}`);
        if (p.status === 'FAILED') throw new Error('The payment was declined. Try again with another card before the time runs out.');
        if (p.status === 'SUCCEEDED') {
          const b = await apiClient<{ flightId?: { _id: string; flightNumber: string } }>(`/flight-bookings/${initial.bookingId}`);
          if (b.flightId?._id === pending.flightId) {
            setPending(null);
            setDone(`Payment received. Your booking now flies on ${b.flightId.flightNumber}.`);
            return;
          }
        }
      }
      throw new Error('The payment is still being processed. Check the booking again in a minute.');
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'The payment could not be started.');
    } finally {
      setBusy(false);
    }
  }

  async function giveUp() {
    setBusy(true);
    setError(null);
    try {
      await apiClient(`/flight-bookings/${initial.bookingId}/change-flight`, { method: 'DELETE' });
      setPending(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not cancel the change.');
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="space-y-4">
        <p role="status" className="rounded-md border border-green-300 bg-green-50 p-4 text-sm text-green-800">
          {done} Seats chosen for the old flight were cleared, so please choose them again.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href={`/bookings/flights/${initial.bookingId}`} className="rounded-lg bg-blue-700 shadow-sm px-4 py-2 text-sm font-medium text-white">
            View the booking
          </Link>
          <Link href={`/bookings/flights/${initial.bookingId}/seats`} className="rounded-md border px-4 py-2 text-sm font-medium">
            Choose seats
          </Link>
        </div>
      </div>
    );
  }

  // capped at the hold length: the browser clock can be a second ahead of the server
  const secondsLeft = pending ? Math.min(600, Math.max(0, Math.floor((new Date(pending.expiresAt).getTime() - now) / 1000))) : 0;
  const pendingFlight = pending ? initial.options.find((o) => o.flightId === pending.flightId) : undefined;

  return (
    <div className="space-y-5">
      {error && <ErrorState message={error} />}

      <section className="rounded-xl border bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Current flight</h2>
        <p className="mt-1 font-semibold">
          {initial.currentFlight.flightNumber} · {initial.currentFlight.departureAirportCode} → {initial.currentFlight.arrivalAirportCode}
        </p>
        <p className="text-sm text-gray-600">
          {when(initial.currentFlight.departureAt)} · paid {egp(initial.currentTotal)}
        </p>
      </section>

      {pending ? (
        <section className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-5">
          <h2 className="font-semibold">Pay the difference to complete the change</h2>
          <p className="text-sm">
            New flight: <strong>{pendingFlight?.flightNumber ?? 'selected flight'}</strong>
            {pendingFlight && <> · {when(pendingFlight.departureAt)}</>}. Amount due: <strong>{egp(pending.amountDue)}</strong>.
          </p>
          {secondsLeft > 0 ? (
            <p className="text-sm text-amber-900">
              The new seats are reserved for {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')} more.
            </p>
          ) : (
            <p className="text-sm text-red-700">The reservation expired. Choose the flight again.</p>
          )}
          <div>
            <label htmlFor="change-card" className="block text-sm font-medium">Test card</label>
            <select id="change-card" value={card} onChange={(e) => setCard(e.target.value as TestCard)} disabled={busy}
              className="mt-1 w-full rounded-md border border-gray-300 bg-white p-2 text-sm sm:w-80">
              <option value="success">Visa test card (payment succeeds)</option>
              <option value="declined">Declined test card (payment fails)</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={pay} disabled={busy || secondsLeft === 0}
              className="rounded-lg bg-blue-700 shadow-sm px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              {busy ? 'Processing...' : `Pay ${egp(pending.amountDue)}`}
            </button>
            <button type="button" onClick={giveUp} disabled={busy} className="rounded-md border bg-white px-4 py-2 text-sm">
              Keep my current flight
            </button>
          </div>
        </section>
      ) : initial.options.length === 0 ? (
        <p className="rounded-xl border bg-white p-5 text-sm text-gray-600">
          No other flights of this airline on this route have free seats in your cabin. Try again later.
        </p>
      ) : (
        <section className="rounded-xl border bg-white p-5">
          <h2 className="font-semibold">Other flights on this route</h2>
          <p className="mt-1 text-sm text-gray-600">Same airline and cabin class. Prices are for all passengers.</p>
          <ul className="mt-3 divide-y">
            {initial.options.map((o) => (
              <li key={o.flightId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="text-sm">
                  <p className="font-medium">{o.flightNumber} · {when(o.departureAt)}</p>
                  <p className="text-gray-600">Arrives {when(o.arrivalAt)} · {o.availableSeats} seats left · new total {egp(o.newTotal)}</p>
                  <p className="mt-0.5">{difference(o.priceDifference)}</p>
                </div>
                <button type="button" onClick={() => setChosen(o)} disabled={busy}
                  className="rounded-md border border-blue-700 px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50">
                  Change to this flight
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ConfirmDialog
        open={!!chosen}
        title={`Change to flight ${chosen?.flightNumber ?? ''}?`}
        message={
          chosen
            ? chosen.priceDifference > 0
              ? `The new seats are reserved while you pay the difference of ${egp(chosen.priceDifference)}. Your chosen seats will be cleared.`
              : chosen.priceDifference < 0
                ? `Your booking moves now and ${egp(-chosen.priceDifference)} is refunded to your card. Your chosen seats will be cleared.`
                : 'Your booking moves now. Your chosen seats will be cleared.'
            : ''
        }
        confirmLabel="Change flight"
        loading={busy}
        onConfirm={change}
        onCancel={() => setChosen(null)}
      />
    </div>
  );
}
