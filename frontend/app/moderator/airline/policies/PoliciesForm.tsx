'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { DEFAULT_REFUND_TIERS, describeRefund, type BaggagePolicy, type CancellationPolicy, type RefundTier } from '@/lib/flights';
import { ErrorState } from '@/components/ErrorState';
import { inputClass } from '@/components/FormField';

type Props = { airlineId: string; baggage: BaggagePolicy; cancellation: CancellationPolicy };

export function PoliciesForm({ airlineId, baggage, cancellation }: Props) {
  const router = useRouter();
  const [cabinKg, setCabinKg] = useState(String(baggage.cabinBaggageKg ?? 0));
  const [checkedKg, setCheckedKg] = useState(String(baggage.checkedBaggageKg ?? 0));
  const [extraPrice, setExtraPrice] = useState(String(baggage.extraBaggagePrice ?? 0));
  const [refundable, setRefundable] = useState(cancellation.refundable === true);
  const [tiers, setTiers] = useState(
    (cancellation.tiers?.length ? cancellation.tiers : DEFAULT_REFUND_TIERS).map((t) => ({
      daysBefore: String(t.daysBefore),
      refundPercent: String(t.refundPercent),
    })),
  );
  const setTier = (i: number, key: 'daysBefore' | 'refundPercent', value: string) =>
    setTiers((all) => all.map((t, j) => (j === i ? { ...t, [key]: value } : t)));
  const parsedTiers: RefundTier[] = tiers.map((t) => ({ daysBefore: Number(t.daysBefore), refundPercent: Number(t.refundPercent) }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const numbers = [cabinKg, checkedKg, extraPrice].map(Number);
    if (numbers.some((n) => !Number.isFinite(n) || n < 0)) {
      setError('All values must be numbers, 0 or more.');
      return;
    }
    if (refundable && parsedTiers.some((t) => !Number.isInteger(t.daysBefore) || t.daysBefore < 0 || !(t.refundPercent >= 0 && t.refundPercent <= 100))) {
      setError('Each refund tier needs whole days (0 or more) and a percent from 0 to 100.');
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
          body: { refundable, tiers: refundable ? parsedTiers : [] },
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

      <fieldset className="space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <legend className="px-1 font-semibold">Baggage (FLT-08)</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {num('cabinKg', 'Cabin bag (kg)', cabinKg, setCabinKg)}
          {num('checkedKg', 'Checked bag included (kg)', checkedKg, setCheckedKg)}
          {num('extraPrice', 'Extra bag price (EGP)', extraPrice, setExtraPrice)}
        </div>
      </fieldset>

      <fieldset className="space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <legend className="px-1 font-semibold">Cancellation (FLT-09)</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={refundable} onChange={(e) => setRefundable(e.target.checked)} />
          Tickets are refundable
        </label>
        {refundable && (
          <div className="space-y-2">
            <p className="text-sm font-medium">Refund by days before departure</p>
            {tiers.map((t, i) => (
              <div key={i} className="grid grid-cols-2 gap-3">
                {num(`days${i}`, 'At least ... days before', t.daysBefore, (v) => setTier(i, 'daysBefore', v))}
                {num(`pct${i}`, 'Refund (%)', t.refundPercent, (v) => setTier(i, 'refundPercent', v))}
              </div>
            ))}
          </div>
        )}
        <ul className="list-disc pl-5 text-xs text-gray-500">
          {describeRefund({ refundable, tiers: parsedTiers }).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </fieldset>

      <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 shadow-sm px-6 py-2 text-sm font-medium text-white disabled:opacity-50">
        {busy ? 'Saving...' : 'Save policies'}
      </button>
    </form>
  );
}
