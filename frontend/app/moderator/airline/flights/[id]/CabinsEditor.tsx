'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { CABIN_CLASSES, cabinLabel, type Cabin, type CabinClass } from '@/lib/flights';
import { ErrorState } from '@/components/ErrorState';
import { inputClass } from '@/components/FormField';

const CABIN_IDS: Record<CabinClass, string> = { ECONOMY: 'ECO', PREMIUM_ECONOMY: 'PRE', BUSINESS: 'BUS', FIRST: 'FST' };

/** FLT-04 / FLT-05: change the price and the number of seats of each cabin, or add a cabin. */
export function CabinsEditor({ flightId, cabins }: { flightId: string; cabins: Cabin[] }) {
  const missing = CABIN_CLASSES.filter((c) => !cabins.some((cab) => cab.cabin === c));
  return (
    <div className="space-y-3">
      {cabins.map((cabin) => (
        <CabinRow key={cabin.cabinId} flightId={flightId} cabin={cabin} />
      ))}
      {missing.length > 0 && <AddCabin flightId={flightId} options={missing} />}
    </div>
  );
}

function CabinRow({ flightId, cabin }: { flightId: string; cabin: Cabin }) {
  const router = useRouter();
  const [price, setPrice] = useState(String(cabin.price));
  const [totalSeats, setTotalSeats] = useState(String(cabin.totalSeats));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const occupied = cabin.totalSeats - cabin.availableSeats;
  const changed = Number(price) !== cabin.price || Number(totalSeats) !== cabin.totalSeats;

  async function save() {
    if (!(Number(price) >= 0) || !Number.isInteger(Number(totalSeats)) || Number(totalSeats) < occupied) {
      setMessage({ ok: false, text: `Price must be 0 or more; seats must be a whole number, at least ${occupied} (already booked).` });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await apiClient(`/flights/${flightId}/cabins/${cabin.cabinId}`, {
        method: 'PATCH',
        body: { price: Number(price), totalSeats: Number(totalSeats) },
      });
      setMessage({ ok: true, text: 'Saved' });
      router.refresh();
    } catch (err) {
      setMessage({ ok: false, text: err instanceof ApiError ? err.message : 'Could not save.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm text-sm">
      <div className="w-36">
        <p className="font-medium">{cabinLabel(cabin.cabin)}</p>
        <p className="text-xs text-gray-500">
          {cabin.availableSeats} left · {occupied} booked/held
        </p>
      </div>
      <label className="space-y-1">
        <span className="text-xs text-gray-500">Price (EGP)</span>
        <input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} className={`${inputClass} w-28`} />
      </label>
      <label className="space-y-1">
        <span className="text-xs text-gray-500">Total seats</span>
        <input type="number" min={occupied} value={totalSeats} onChange={(e) => setTotalSeats(e.target.value)} className={`${inputClass} w-28`} />
      </label>
      <button type="button" onClick={save} disabled={busy || !changed} className="rounded-lg bg-blue-600 shadow-sm px-3 py-2 text-white disabled:opacity-40">
        {busy ? 'Saving...' : 'Save'}
      </button>
      {message && <span className={message.ok ? 'text-green-700' : 'text-red-600'}>{message.text}</span>}
    </div>
  );
}

function AddCabin({ flightId, options }: { flightId: string; options: CabinClass[] }) {
  const router = useRouter();
  const [cabin, setCabin] = useState<CabinClass>(options[0]);
  const [price, setPrice] = useState('');
  const [totalSeats, setTotalSeats] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    if (price === '' || !(Number(price) >= 0) || !Number.isInteger(Number(totalSeats)) || Number(totalSeats) < 1) {
      setError('Enter a price (0 or more) and at least 1 seat.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiClient(`/flights/${flightId}/cabins`, {
        method: 'POST',
        body: { cabinId: CABIN_IDS[cabin], cabin, price: Number(price), totalSeats: Number(totalSeats) },
      });
      setPrice('');
      setTotalSeats('');
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not add the cabin.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 rounded-md border border-dashed p-3 text-sm">
      {error && <ErrorState message={error} />}
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1">
          <span className="text-xs text-gray-500">New cabin</span>
          <select value={cabin} onChange={(e) => setCabin(e.target.value as CabinClass)} className={`${inputClass} w-40`}>
            {options.map((c) => (
              <option key={c} value={c}>
                {cabinLabel(c)}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs text-gray-500">Price (EGP)</span>
          <input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} className={`${inputClass} w-28`} />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-gray-500">Total seats</span>
          <input type="number" min={1} value={totalSeats} onChange={(e) => setTotalSeats(e.target.value)} className={`${inputClass} w-28`} />
        </label>
        <button type="button" onClick={add} disabled={busy} className="rounded-md border px-3 py-2 disabled:opacity-40">
          {busy ? 'Adding...' : '+ Add cabin'}
        </button>
      </div>
    </div>
  );
}
