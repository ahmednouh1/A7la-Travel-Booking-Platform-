import type { Metadata } from 'next';
import { Suspense } from 'react';
import { apiPublicServer } from '@/lib/api.server';
import { first, parseStay, type HotelSearchResponse } from '@/lib/hotels';
import { HotelCard } from '@/components/HotelCard';
import { HotelEmptyState } from '@/components/HotelEmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { Pagination } from '@/components/Pagination';
import { SearchForm } from './SearchForm';
import { connection } from 'next/server';

export const metadata: Metadata = {
  title: 'Search hotels',
  description: 'Find hotels by destination, dates and number of guests.',
};

type SP = Record<string, string | string[] | undefined>;
const PAGE_SIZE = 6;

export default async function HotelSearchPage({ searchParams }: { searchParams: Promise<SP> }) {
   await connection();
  const sp = await searchParams;
  const destination = (first(sp.destination) ?? '').trim();
  const stay = parseStay(sp);
  const showResults = destination.length >= 2 && stay.ready;
  const formError = destination || stay.checkIn || stay.checkOut
    ? destination.length < 2 ? 'Enter a destination (at least 2 characters).' : stay.error
    : null;

  return (
    <div className="mx-auto w-full min-w-0 max-w-[calc(100vw_-_4rem)] space-y-8 px-4 py-10 text-gray-900 dark:text-gray-100 lg:max-w-6xl sm:px-6">
      <header>
        <p className="text-base font-semibold tracking-wide text-blue-700 dark:text-blue-300">STAYS</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">Search hotels</h1>
      </header>
      <SearchForm values={{
        destination,
        checkIn: stay.checkIn,
        checkOut: stay.checkOut,
        guests: String(stay.guests),
        minPrice: first(sp.minPrice) ?? '',
        maxPrice: first(sp.maxPrice) ?? '',
        amenities: first(sp.amenities) ?? '',
        sortBy: first(sp.sortBy) ?? 'name',
        sortOrder: first(sp.sortOrder) ?? 'asc',
      }} />
      {formError && <ErrorState message={formError} />}
      {showResults ? (
        <Suspense key={JSON.stringify(sp)} fallback={<Loading label="Searching hotels..." className="text-base text-gray-700 dark:text-gray-200" />}>
          <Results sp={sp} destination={destination} />
        </Suspense>
      ) : (
        !formError && <HotelEmptyState title="Where to?" hint="Enter a destination and your dates to see available hotels." />
      )}
    </div>
  );
}

async function Results({ sp, destination }: { sp: SP; destination: string }) {
  const stay = parseStay(sp);
  const params = new URLSearchParams({ destination, checkIn: stay.checkIn, checkOut: stay.checkOut, guests: String(stay.guests) });
  for (const key of ['minPrice', 'maxPrice', 'amenities', 'sortBy', 'sortOrder']) {
    const value = first(sp[key]);
    if (value) params.set(key, value);
  }

  let data: HotelSearchResponse;
  try {
    data = await apiPublicServer<HotelSearchResponse>(`/hotels/search?${params}`);
  } catch (error) {
    return <ErrorState message={error instanceof Error ? error.message : 'Hotels could not be loaded.'} />;
  }

  // The backend returns every match, so pagination happens here.
  const totalPages = Math.max(1, Math.ceil(data.hotels.length / PAGE_SIZE));
  const page = Math.min(Math.max(Number(first(sp.page)) || 1, 1), totalPages);
  const visible = data.hotels.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const query: Record<string, string | undefined> = Object.fromEntries(params);

  if (data.hotels.length === 0) {
    return <HotelEmptyState title="No hotels available" hint="Try different dates, fewer filters, or another destination." />;
  }
  return (
    <section className="space-y-4" aria-live="polite">
      <p className="text-base font-medium text-gray-700 dark:text-gray-200">{data.totalHotels} hotel{data.totalHotels === 1 ? '' : 's'} in {data.destination}</p>
      {visible.map((hotel) => (
        <HotelCard key={hotel._id} hotel={hotel} stay={{ checkIn: stay.checkIn, checkOut: stay.checkOut, guests: stay.guests }} />
      ))}
      <Pagination page={page} totalPages={totalPages} basePath="/hotels/search" query={query} />
    </section>
  );
}
