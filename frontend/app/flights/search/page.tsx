import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SearchHero } from '@/components/SearchHero';
import { apiServer } from '@/lib/api.server';
import { ApiError } from '@/lib/api-error';
import { getAirlines, getAirports } from '@/lib/flights.server';
import { airlineIdOf, cityLabel, dateAt, type Airport, type FlightSearchResult } from '@/lib/flights';
import { FlightCard } from '@/components/flights/FlightCard';
import { Pagination } from '@/components/Pagination';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { SearchForm } from './SearchForm';

export const metadata: Metadata = {
  title: 'Search flights',
  description: 'Search one-way and round-trip flights by route, date, cabin and price.',
};

type Query = Record<string, string | undefined>;
type Props = { searchParams: Promise<Query> };

// FLT-11 / FLT-12 / FLT-15: Dynamic SSR, because results depend on the query and on live seat availability.
export default function FlightSearchPage({ searchParams }: Props) {
  return (
    <SearchHero eyebrow="Flights" title="Search flights" subtitle="One-way or round trip, any cabin. Every price is in EGP.">
      <Suspense fallback={<div className="h-48 rounded-2xl border border-gray-200 bg-white shadow-xl shadow-gray-900/10" />}>
        <SearchContent searchParams={searchParams} />
      </Suspense>
    </SearchHero>
  );
}

// Only the keys the backend understands are forwarded
const KEYS = ['from', 'to', 'departureDate', 'returnDate', 'tripType', 'cabin', 'adults', 'children', 'infants', 'minPrice', 'maxPrice', 'sort', 'order', 'page'];

async function SearchContent({ searchParams }: Props) {
  const query = await searchParams;
  let airports: Map<string, Airport>;
  try {
    airports = await getAirports();
  } catch {
    return <ErrorState message="Could not load airports. Is the backend running?" />;
  }

  const form = <SearchForm airports={[...airports.values()]} values={query} />;
  if (!query.from || !query.to || !query.departureDate) {
    return (
      <>
        {form}
        <EmptyState title="Where do you want to fly?" hint="Choose your origin, destination and date to see available flights." />
      </>
    );
  }

  const params = new URLSearchParams();
  for (const key of KEYS) if (query[key]) params.set(key, query[key]!);
  if (query.tripType !== 'round-trip') params.delete('returnDate');
  params.set('limit', '10');

  let result: FlightSearchResult;
  try {
    result = await apiServer<FlightSearchResult>(`/flights/search?${params}`);
  } catch (error) {
    return (
      <>
        {form}
        <ErrorState message={error instanceof ApiError ? error.message : 'Search failed. Please try again.'} />
      </>
    );
  }

  const airlines = await getAirlines([...result.items, ...result.returnFlights].map(airlineIdOf));
  const passengers = ['adults', 'children', 'infants'].reduce((sum, k) => sum + (Number(query[k]) || (k === 'adults' ? 1 : 0)), 0);
  const fromCity = cityLabel(airports.get(query.from.toUpperCase())?.cityId ?? query.from);
  const toCity = cityLabel(airports.get(query.to.toUpperCase())?.cityId ?? query.to);
  const pageQuery = Object.fromEntries(KEYS.filter((k) => k !== 'page').map((k) => [k, query[k]]));

  return (
    <>
      {form}
      <section className="space-y-3" aria-labelledby="outbound-title">
        <h2 id="outbound-title" className="text-lg font-semibold">
          {fromCity} &rarr; {toCity}
          <span className="ml-2 text-sm font-normal text-gray-500">
            {dateAt(`${query.departureDate}T12:00:00Z`)} · {result.total} flight{result.total === 1 ? '' : 's'}
          </span>
        </h2>
        {result.items.length === 0 ? (
          <EmptyState title="No flights found" hint="Try another date, a different cabin or a wider price range." />
        ) : (
          result.items.map((flight) => (
            <FlightCard key={flight._id} flight={flight} airlineName={airlines.get(airlineIdOf(flight))?.name} airports={airports} passengers={passengers} />
          ))
        )}
        <Pagination page={result.page} totalPages={result.pages} basePath="/flights/search" query={pageQuery} />
      </section>

      {result.tripType === 'round-trip' && (
        <section className="space-y-3" aria-labelledby="return-title">
          <h2 id="return-title" className="text-lg font-semibold">
            {toCity} &rarr; {fromCity}
            <span className="ml-2 text-sm font-normal text-gray-500">
              {query.returnDate && dateAt(`${query.returnDate}T12:00:00Z`)} · return
            </span>
          </h2>
          {result.returnFlights.length === 0 ? (
            <EmptyState title="No return flights found" hint="Try another return date." />
          ) : (
            result.returnFlights.map((flight) => (
              <FlightCard key={flight._id} flight={flight} airlineName={airlines.get(airlineIdOf(flight))?.name} airports={airports} passengers={passengers} />
            ))
          )}
          <p className="text-xs text-gray-500">Book the outbound and the return flight one after the other.</p>
        </section>
      )}
    </>
  );
}
