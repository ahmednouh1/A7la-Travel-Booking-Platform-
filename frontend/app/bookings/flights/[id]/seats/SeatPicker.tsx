'use client';

import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { ErrorState } from '@/components/ErrorState';

type SeatStatus = 'FREE' | 'TAKEN' | 'MINE';
export type SeatMap = {
  bookingId: string;
  bookingReference: string;
  cabin: string;
  flight: { flightNumber: string; departureAirportCode: string; arrivalAirportCode: string; departureAt: string };
  canChoose: boolean;
  lockedReason: string | null;
  passengers: { index: number; name: string; passengerType: string; seat: string | null }[];
  rows: { row: number; seats: { seat: string; status: SeatStatus; passengerIndex?: number }[] }[];
};

// An aisle after seat C (A B C | D E F, or A C | D F in business and first)
const aisleAfter = (seat: string) => seat.endsWith('C');

/** FLT-28 (optional): pick a passenger, then click a free seat. The backend checks the seat again. */
export function SeatPicker({ initial }: { initial: SeatMap }) {
  const [map, setMap] = useState(initial);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function choose(seat: string) {
    setBusy(seat);
    setError(null);
    setNotice(null);
    try {
      const next = await apiClient<SeatMap>(`/flight-bookings/${map.bookingId}/seat`, {
        method: 'PATCH',
        body: { passengerIndex: active, seat },
      });
      setMap(next);
      setNotice(`Seat ${seat} saved for ${next.passengers[active]?.name}.`);
      const nextWithout = next.passengers.find((p) => !p.seat);
      if (nextWithout) setActive(nextWithout.index);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The seat could not be saved.');
      // Someone may have taken it: reload the map
      apiClient<SeatMap>(`/flight-bookings/${map.bookingId}/seats`).then(setMap).catch(() => undefined);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      {!map.canChoose && <ErrorState message={map.lockedReason ?? 'Seats cannot be chosen for this booking.'} />}
      {error && <ErrorState message={error} />}
      {notice && (
        <p role="status" className="rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-800">
          {notice}
        </p>
      )}

      <section className="rounded-xl border bg-white p-5">
        <h2 className="font-semibold">Passengers</h2>
        <p className="mt-1 text-sm text-gray-600">Select a passenger, then click a free seat.</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {map.passengers.map((p) => (
            <li key={p.index}>
              <button
                type="button"
                onClick={() => setActive(p.index)}
                aria-pressed={active === p.index}
                className={`w-full rounded-md border px-3 py-2 text-left text-sm ${active === p.index ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600' : 'hover:bg-gray-50'}`}
              >
                <span className="font-medium">{p.name}</span>
                <span className="text-gray-500"> · {p.passengerType.toLowerCase()}</span>
                <span className="block text-xs text-gray-600">Seat: {p.seat ?? 'not chosen'}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border bg-white p-5">
        <div className="flex flex-wrap gap-4 text-xs text-gray-700">
          <Legend className="border-gray-300 bg-white" label="Free" />
          <Legend className="border-blue-700 bg-blue-600" label="Your booking" />
          <Legend className="border-gray-300 bg-gray-300" label="Taken" />
        </div>
        <div className="mt-4 space-y-1.5 overflow-x-auto" role="grid" aria-label="Seat map">
          {map.rows.map((row) => (
            <div key={row.row} role="row" className="flex items-center gap-1.5">
              <span className="w-7 text-right text-xs text-gray-500">{row.row}</span>
              {row.seats.map((s) => {
                const mine = s.status === 'MINE';
                const taken = s.status === 'TAKEN';
                const owner = mine ? map.passengers[s.passengerIndex ?? -1]?.name : undefined;
                return (
                  <span key={s.seat} className={`flex ${aisleAfter(s.seat) ? 'mr-5' : ''}`}>
                    <button
                      type="button"
                      role="gridcell"
                      disabled={!map.canChoose || taken || mine || busy !== null}
                      onClick={() => choose(s.seat)}
                      title={taken ? `${s.seat}: taken` : mine ? `${s.seat}: ${owner}` : `${s.seat}: free`}
                      aria-label={taken ? `Seat ${s.seat}, taken` : mine ? `Seat ${s.seat}, ${owner}` : `Seat ${s.seat}, free`}
                      className={`h-9 w-9 rounded-md border text-[11px] font-medium ${
                        mine
                          ? 'border-blue-700 bg-blue-600 text-white'
                          : taken
                            ? 'cursor-not-allowed border-gray-300 bg-gray-300 text-gray-500'
                            : 'border-gray-300 bg-white text-gray-800 hover:border-blue-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-60'
                      }`}
                    >
                      {busy === s.seat ? '…' : s.seat}
                    </button>
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`inline-block h-4 w-4 rounded border ${className}`} />
      {label}
    </span>
  );
}
