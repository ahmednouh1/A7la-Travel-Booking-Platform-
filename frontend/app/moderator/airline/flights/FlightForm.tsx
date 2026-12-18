'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { CABIN_CLASSES, cabinLabel, cityLabel, localInputToUtc, utcToLocalInput, type Airport, type CabinClass, type Flight } from '@/lib/flights';
import { ErrorState } from '@/components/ErrorState';
import { inputClass } from '@/components/FormField';

type CabinRow = { cabin: CabinClass; price: string; totalSeats: string };
const CABIN_IDS: Record<CabinClass, string> = { ECONOMY: 'ECO', PREMIUM_ECONOMY: 'PRE', BUSINESS: 'BUS', FIRST: 'FST' };

type Props = { airlineId: string; airports: Airport[]; flight?: Flight };

/**
 * Create (FLT-03, FLT-04) or edit (FLT-05) a flight.
 * Times are typed in the LOCAL time of each airport and converted to UTC before they are sent.
 */
export function FlightForm({ airlineId, airports, flight }: Props) {
  const router = useRouter();
  const editing = !!flight;
  const zone = (code: string) => airports.find((a) => a.iataCode === code)?.timeZone ?? 'UTC';
  const sorted = [...airports].sort((a, b) => a.cityId.localeCompare(b.cityId));

  const [flightNumber, setFlightNumber] = useState(flight?.flightNumber ?? '');
  const [from, setFrom] = useState(flight?.departureAirportCode ?? '');
  const [to, setTo] = useState(flight?.arrivalAirportCode ?? '');
  const [departure, setDeparture] = useState(flight ? utcToLocalInput(flight.departureAt, zone(flight.departureAirportCode)) : '');
  const [arrival, setArrival] = useState(flight ? utcToLocalInput(flight.arrivalAt, zone(flight.arrivalAirportCode)) : '');
  const [aircraft, setAircraft] = useState(flight?.aircraft ?? '');
  const [status, setStatus] = useState<'SCHEDULED' | 'DELAYED'>(flight?.status === 'DELAYED' ? 'DELAYED' : 'SCHEDULED');
  const [cabins, setCabins] = useState<CabinRow[]>([{ cabin: 'ECONOMY', price: '', totalSeats: '' }]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  function validate(): string | null {
    if (!/^[A-Z0-9]{2,3}\d{1,4}$/i.test(flightNumber.trim())) return 'Flight number looks like MS123 (airline code + digits).';
    if (!from || !to) return 'Choose both airports.';
    if (from === to) return 'Departure and arrival airports must be different.';
    if (!departure || !arrival) return 'Enter the departure and arrival times.';
    if (new Date(localInputToUtc(arrival, zone(to))) <= new Date(localInputToUtc(departure, zone(from)))) {
      return 'Arrival must be after departure (both are local airport times).';
    }
    if (!editing) {
      if (cabins.length === 0) return 'Add at least one cabin.';
      if (new Set(cabins.map((c) => c.cabin)).size !== cabins.length) return 'Each cabin class can only be added once.';
      if (cabins.some((c) => !(Number(c.price) >= 0) || c.price === '' || !(Number.isInteger(Number(c.totalSeats)) && Number(c.totalSeats) > 0))) {
        return 'Every cabin needs a price (0 or more) and a whole number of seats (1 or more).';
      }
    }
    return null;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    setSaved(false);
    const schedule = {
      flightNumber: flightNumber.trim().toUpperCase(),
      departureAirportCode: from,
      arrivalAirportCode: to,
      departureAt: localInputToUtc(departure, zone(from)),
      arrivalAt: localInputToUtc(arrival, zone(to)),
      ...(aircraft.trim() ? { aircraft: aircraft.trim() } : {}),
    };
    try {
      if (editing) {
        await apiClient(`/flights/${flight._id}`, { method: 'PATCH', body: { ...schedule, status } });
        setSaved(true);
        router.refresh();
      } else {
        const created = await apiClient<Flight>('/flights', {
          method: 'POST',
          body: {
            airlineId,
            ...schedule,
            cabins: cabins.map((c) => ({ cabinId: CABIN_IDS[c.cabin], cabin: c.cabin, price: Number(c.price), totalSeats: Number(c.totalSeats) })),
          },
        });
        router.push(`/moderator/airline/flights/${created._id}`);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the flight.');
    } finally {
      setBusy(false);
    }
  }

  const airportSelect = (id: string, label: string, value: string, set: (v: string) => void) => (
    <label htmlFor={id} className="space-y-1 text-sm">
      <span className="font-medium">{label}</span>
      <select id={id} value={value} onChange={(e) => set(e.target.value)} className={inputClass}>
        <option value="">Choose airport</option>
        {sorted.map((a) => (
          <option key={a.iataCode} value={a.iataCode}>
            {cityLabel(a.cityId)} ({a.iataCode})
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <form onSubmit={submit} className="space-y-5 rounded-xl border border-gray-200 bg-white p-5 shadow-sm" noValidate>
      {error && <ErrorState message={error} />}
      {saved && <p className="rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-700">Flight saved.</p>}

      <div className="grid gap-3 sm:grid-cols-3">
        <label htmlFor="flightNumber" className="space-y-1 text-sm">
          <span className="font-medium">Flight number</span>
          <input id="flightNumber" value={flightNumber} onChange={(e) => setFlightNumber(e.target.value)} placeholder="MS985" className={`${inputClass} uppercase`} />
        </label>
        <label htmlFor="aircraft" className="space-y-1 text-sm">
          <span className="font-medium">Aircraft (optional)</span>
          <input id="aircraft" value={aircraft} onChange={(e) => setAircraft(e.target.value)} placeholder="Boeing 737-800" className={inputClass} />
        </label>
        {editing && (
          <label htmlFor="status" className="space-y-1 text-sm">
            <span className="font-medium">Status</span>
            <select id="status" value={status} onChange={(e) => setStatus(e.target.value as 'SCHEDULED' | 'DELAYED')} className={inputClass}>
              <option value="SCHEDULED">Scheduled</option>
              <option value="DELAYED">Delayed</option>
            </select>
          </label>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {airportSelect('from', 'From', from, setFrom)}
        {airportSelect('to', 'To', to, setTo)}
        <label htmlFor="departure" className="space-y-1 text-sm">
          <span className="font-medium">Departure (local time{from ? ` in ${from}` : ''})</span>
          <input id="departure" type="datetime-local" value={departure} onChange={(e) => setDeparture(e.target.value)} className={inputClass} />
        </label>
        <label htmlFor="arrival" className="space-y-1 text-sm">
          <span className="font-medium">Arrival (local time{to ? ` in ${to}` : ''})</span>
          <input id="arrival" type="datetime-local" value={arrival} onChange={(e) => setArrival(e.target.value)} className={inputClass} />
        </label>
      </div>

      {!editing && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Cabins</legend>
          {cabins.map((row, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2">
              <select
                aria-label="Cabin class"
                value={row.cabin}
                onChange={(e) => setCabins(cabins.map((c, j) => (j === i ? { ...c, cabin: e.target.value as CabinClass } : c)))}
                className={inputClass}
              >
                {CABIN_CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {cabinLabel(c)}
                  </option>
                ))}
              </select>
              <input
                aria-label="Price per passenger"
                type="number"
                min={0}
                placeholder="Price (EGP)"
                value={row.price}
                onChange={(e) => setCabins(cabins.map((c, j) => (j === i ? { ...c, price: e.target.value } : c)))}
                className={inputClass}
              />
              <input
                aria-label="Total seats"
                type="number"
                min={1}
                placeholder="Seats"
                value={row.totalSeats}
                onChange={(e) => setCabins(cabins.map((c, j) => (j === i ? { ...c, totalSeats: e.target.value } : c)))}
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => setCabins(cabins.filter((_, j) => j !== i))}
                disabled={cabins.length === 1}
                className="rounded-md border px-3 py-2 text-sm disabled:opacity-40"
                aria-label="Remove cabin"
              >
                &times;
              </button>
            </div>
          ))}
          {cabins.length < CABIN_CLASSES.length && (
            <button
              type="button"
              onClick={() => setCabins([...cabins, { cabin: CABIN_CLASSES.find((c) => !cabins.some((r) => r.cabin === c))!, price: '', totalSeats: '' }])}
              className="text-sm text-blue-600 hover:underline"
            >
              + Add cabin
            </button>
          )}
        </fieldset>
      )}

      <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 shadow-sm px-6 py-2 text-sm font-medium text-white disabled:opacity-50">
        {busy ? 'Saving...' : editing ? 'Save schedule' : 'Create flight'}
      </button>
    </form>
  );
}
