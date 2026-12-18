'use client';

import { useState } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { inputClass } from '@/components/FormField';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';

type Flight = {
  _id: string;
  flightNumber: string;
  departureAirportCode: string;
  arrivalAirportCode: string;
  departureAt: string;
  arrivalAt: string;
  status: string;
  cabins: { cabinId: string; cabin: string; price: number; availableSeats: number }[];
};

type FlightSearchResponse = {
  items: Flight[];
  returnFlights: Flight[];
  total: number;
};

const buttonClass = 'rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm text-white disabled:opacity-50';
const message = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Could not search flights. Please try again.';
const dateTime = (value: string) =>
  new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function FlightSearch({ itineraryId, defaultDate }: { itineraryId: string; defaultDate: string }) {
  const [results, setResults] = useState<FlightSearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const query = new URLSearchParams({
      from: String(form.get('from') ?? '').trim().toUpperCase(),
      to: String(form.get('to') ?? '').trim().toUpperCase(),
      departureDate: String(form.get('departureDate') ?? ''),
      adults: String(form.get('adults') ?? '1'),
      tripType: 'one-way',
    });
    const cabin = String(form.get('cabin') ?? '');
    if (cabin) query.set('cabin', cabin);

    setLoading(true);
    setError(null);
    setResults(null);
    try {
      setResults(await apiClient<FlightSearchResponse>(`/itineraries/${itineraryId}/flights?${query}`));
    } catch (requestError) {
      setError(message(requestError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div>
        <h3 className="font-semibold">Find flights</h3>
        <p className="text-sm text-gray-600">Search using airport IATA codes, such as CAI or LXR.</p>
      </div>
      <form onSubmit={search} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <input name="from" required minLength={3} maxLength={3} pattern="[A-Za-z]{3}" placeholder="From (IATA)" aria-label="Departure airport code" className={inputClass} />
        <input name="to" required minLength={3} maxLength={3} pattern="[A-Za-z]{3}" placeholder="To (IATA)" aria-label="Arrival airport code" className={inputClass} />
        <input name="departureDate" type="date" required defaultValue={defaultDate} aria-label="Departure date" className={inputClass} />
        <input name="adults" type="number" min="1" max="9" required defaultValue="1" aria-label="Adult passengers" className={inputClass} />
        <select name="cabin" defaultValue="" aria-label="Cabin" className={inputClass}>
          <option value="">Any cabin</option>
          <option value="ECONOMY">Economy</option>
          <option value="PREMIUM_ECONOMY">Premium economy</option>
          <option value="BUSINESS">Business</option>
          <option value="FIRST">First</option>
        </select>
        <button type="submit" disabled={loading} className={`${buttonClass} sm:col-span-2 lg:col-span-5`}>
          {loading ? 'Searching flights...' : 'Search flights'}
        </button>
      </form>

      {loading && <p role="status" className="text-sm text-gray-500">Loading flight results...</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {results && results.items.length === 0 && (
        <EmptyState title="No flights found" hint="Try another route or departure date." />
      )}
      {results && results.items.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-gray-600">{results.total} flight{results.total === 1 ? '' : 's'} found.</p>
          <ul className="space-y-3">
            {results.items.map((flight) => <FlightResult key={flight._id} flight={flight} />)}
          </ul>
        </div>
      )}
    </section>
  );
}

function FlightResult({ flight }: { flight: Flight }) {
  return (
    <li className="space-y-2 rounded-md bg-gray-50 p-3">
      <div className="flex flex-wrap justify-between gap-2">
        <h4 className="font-medium">{flight.flightNumber}</h4>
        <span className="text-sm text-gray-600">{flight.status}</span>
      </div>
      <p className="text-sm">
        {flight.departureAirportCode} → {flight.arrivalAirportCode}
      </p>
      <p className="text-sm text-gray-600">
        Departs {dateTime(flight.departureAt)} · Arrives {dateTime(flight.arrivalAt)}
      </p>
      <ul className="flex flex-wrap gap-2">
        {flight.cabins.map((cabin) => (
          <li key={cabin.cabinId} className="rounded border bg-white px-2 py-1 text-xs">
            {cabin.cabin.replace('_', ' ')} · {cabin.price} · {cabin.availableSeats} seats
          </li>
        ))}
      </ul>
    </li>
  );
}
