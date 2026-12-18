'use client';

import { useState } from 'react';
import Form from 'next/form';
import { CABIN_CLASSES, cabinLabel, cityLabel, type Airport } from '@/lib/flights';
import { inputClass } from '@/components/FormField';

type Props = { airports: Airport[]; values: Record<string, string | undefined> };

/** GET form: the search lives in the URL, so results can be shared, bookmarked and paginated. */
export function SearchForm({ airports, values }: Props) {
  const [tripType, setTripType] = useState(values.tripType === 'round-trip' ? 'round-trip' : 'one-way');
  const sorted = [...airports].sort((a, b) => a.cityId.localeCompare(b.cityId));
  const today = new Date().toISOString().slice(0, 10);

  const airportSelect = (name: 'from' | 'to', label: string) => (
    <label className="space-y-1 text-sm">
      <span className="font-medium">{label}</span>
      <select name={name} defaultValue={values[name]?.toUpperCase() ?? ''} required className={inputClass}>
        <option value="" disabled>
          Choose airport
        </option>
        {sorted.map((a) => (
          <option key={a.iataCode} value={a.iataCode}>
            {cityLabel(a.cityId)} ({a.iataCode}) – {a.name}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <Form action="/flights/search" className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-xl shadow-gray-900/10 sm:p-6">
      <fieldset className="flex gap-4 text-sm">
        <legend className="sr-only">Trip type</legend>
        {(['one-way', 'round-trip'] as const).map((t) => (
          <label key={t} className="flex items-center gap-1.5">
            <input type="radio" name="tripType" value={t} checked={tripType === t} onChange={() => setTripType(t)} />
            {t === 'one-way' ? 'One way' : 'Round trip'}
          </label>
        ))}
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {airportSelect('from', 'From')}
        {airportSelect('to', 'To')}
        <label className="space-y-1 text-sm">
          <span className="font-medium">Departure</span>
          <input type="date" name="departureDate" min={today} defaultValue={values.departureDate} required className={inputClass} />
        </label>
        {tripType === 'round-trip' && (
          <label className="space-y-1 text-sm">
            <span className="font-medium">Return</span>
            <input type="date" name="returnDate" min={today} defaultValue={values.returnDate} required className={inputClass} />
          </label>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {([
          ['adults', 'Adults', 1],
          ['children', 'Children (2-11)', 0],
          ['infants', 'Infants (<2)', 0],
        ] as const).map(([name, label, min]) => (
          <label key={name} className="space-y-1 text-sm">
            <span className="font-medium">{label}</span>
            <input type="number" name={name} min={min} max={9} defaultValue={values[name] ?? String(min)} className={inputClass} />
          </label>
        ))}
        <label className="space-y-1 text-sm">
          <span className="font-medium">Cabin</span>
          <select name="cabin" defaultValue={values.cabin ?? ''} className={inputClass}>
            <option value="">Any cabin</option>
            {CABIN_CLASSES.map((c) => (
              <option key={c} value={c}>
                {cabinLabel(c)}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium">Max price (EGP)</span>
          <input type="number" name="maxPrice" min={0} defaultValue={values.maxPrice} placeholder="Any" className={inputClass} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium">Sort by</span>
          <select name="sort" defaultValue={values.sort ?? 'departureAt'} className={inputClass}>
            <option value="departureAt">Departure time</option>
            <option value="arrivalAt">Arrival time</option>
            <option value="flightNumber">Flight number</option>
          </select>
        </label>
      </div>

      <button type="submit" className="rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
        Search flights
      </button>
    </Form>
  );
}
