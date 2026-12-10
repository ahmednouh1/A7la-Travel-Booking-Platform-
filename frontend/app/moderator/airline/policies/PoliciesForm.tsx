'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import type { BaggagePolicy, CancellationPolicy } from '@/lib/flights';
import { ErrorState } from '@/components/ErrorState';
import { inputClass } from '@/components/FormField';

type Props = { airlineId: string; baggage: BaggagePolicy; cancellation: CancellationPolicy };

export function PoliciesForm({ airlineId, baggage, cancellation }: Props) {
  const router = useRouter();
  const [cabinKg, setCabinKg] = useState(String(baggage.cabinBaggageKg ?? 0));
  const [checkedKg, setCheckedKg] = useState(String(baggage.checkedBaggageKg ?? 0));
  const [extraPrice, setExtraPrice] = useState(String(baggage.extraBaggagePrice ?? 0));
  const [refundable, setRefundable] = useState(cancellation.refundable === true);
  const [deadlineHours, setDeadlineHours] = useState(String(cancellation.deadlineHours ?? 0));
  const [fee, setFee] = useState(String(cancellation.fee ?? 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const numbers = [cabinKg, checkedKg, extraPrice, deadlineHours, fee].map(Number);
    if (numbers.some((n) => !Number.isFinite(n) || n < 0)) {
      setError('All values must be numbers, 0 or more.');
      return;
    }
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      // Same keys the refund calculation reads (flight-bookings.service.ts)
      await Promise.all([
        apiClient(`/airlines/${airlineId}/baggage-policy`, {
          method: 'PUT',
          body: { cabinBaggageKg: numbers[0], checkedBaggageKg: numbers[1], extraBaggagePrice: numbers[2] },
        }),
        apiClient(`/airlines/${airlineId}/cancellation-policy`, {
          method: 'PUT',
          body: { refundable, deadlineHours: numbers[3], fee: numbers[4] },
        }),
      ]);
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the policies.');
    } finally {
      setBusy(false);
    }
  }

  const num = (id: string, label: string, value: string, set: (v: string) => void, disabled = false) => (
    <label htmlFor={id} className="space-y-1 text-sm">
      <span className="font-medium">{label}</span>
      <input id={id} type="number" min={0} value={value} disabled={disabled} onChange={(e) => set(e.target.value)} className={inputClass} />
    </label>
  );

  return (
    <form onSubmit={save} className="space-y-6" noValidate>
      {error && <ErrorState message={error} />}
      {saved && <p className="rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-700">Policies saved.</p>}

      <fieldset className="space-y-3 rounded-md border p-5">
        <legend className="px-1 font-semibold">Baggage (FLT-08)</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {num('cabinKg', 'Cabin bag (kg)', cabinKg, setCabinKg)}
          {num('checkedKg', 'Checked bag included (kg)', checkedKg, setCheckedKg)}
          {num('extraPrice', 'Extra bag price ($)', extraPrice, setExtraPrice)}
        </div>
      </fieldset>

      <fieldset className="space-y-3 rounded-md border p-5">
        <legend className="px-1 font-semibold">Cancellation (FLT-09)</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={refundable} onChange={(e) => setRefundable(e.target.checked)} />
          Tickets are refundable
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          {num('deadline', 'Cancel at least ... hours before departure', deadlineHours, setDeadlineHours, !refundable)}
          {num('fee', 'Cancellation fee ($)', fee, setFee, !refundable)}
        </div>
        <p className="text-xs text-gray-500">
          {refundable
            ? `Example: a $300 ticket cancelled ${deadlineHours || 0}+ hours before departure is refunded $${Math.max(0, 300 - Number(fee || 0))}.`
            : 'Non-refundable: cancelled confirmed tickets get no refund.'}
        </p>
      </fieldset>

      <button type="submit" disabled={busy} className="rounded-md bg-blue-600 px-6 py-2 text-sm font-medium text-white disabled:opacity-50">
        {busy ? 'Saving...' : 'Save policies'}
      </button>
    </form>
  );
}
