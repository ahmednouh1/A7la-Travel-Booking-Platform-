import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/PageHeader';
import { TripCover } from '@/components/itineraries/TripCover';
import { Suspense } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { Pagination } from '@/components/Pagination';
import { apiServer } from '@/lib/api.server';
import { ApiError } from '@/lib/api-error';
import type { ItinerarySummary, Paginated } from '@/lib/itinerary-types';
import { inputClass } from '@/components/FormField';

export const metadata: Metadata = { title: 'Explore itineraries' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function PublicItinerariesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Community" title="Explore public itineraries" description="Find trips shared by other travelers. Open one to see the plan, save it, or clone it into your own itineraries." />
      <Suspense fallback={<Loading label="Loading search filters..." />}>
        <SearchForm searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<Loading label="Searching public itineraries..." />}>
        <PublicItineraryList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SearchForm({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  return (
    <form action="/itineraries/public" method="get" className="grid gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:grid-cols-4">
      <input
        name="q"
        defaultValue={firstValue(params.q)}
        placeholder="Title, country or city"
        aria-label="Search public itineraries"
        className={inputClass}
      />
      <input
        name="country"
        defaultValue={firstValue(params.country)}
        placeholder="Country"
        aria-label="Country"
        className={inputClass}
      />
      <input
        name="city"
        defaultValue={firstValue(params.city)}
        placeholder="City"
        aria-label="City"
        className={inputClass}
      />
      <div className="flex gap-2">
        <button className="rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm text-white">Search</button>
        <Link href="/itineraries/public" className="rounded-md border px-4 py-2 text-sm">
          Clear
        </Link>
      </div>
    </form>
  );
}

async function PublicItineraryList({ searchParams }: { searchParams: SearchParams }) {
  const values = await searchParams;
  const filters = {
    q: firstValue(values.q).trim(),
    country: firstValue(values.country).trim(),
    city: firstValue(values.city).trim(),
  };
  const requestedPage = Number(firstValue(values.page));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const query = new URLSearchParams({ page: String(page), limit: '9' });
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }

  let data: Paginated<ItinerarySummary>;
  try {
    data = await apiServer<Paginated<ItinerarySummary>>(`/itineraries/public/search?${query}`);
  } catch (error) {
    return <ErrorState message={error instanceof ApiError ? error.message : 'Could not load public itineraries.'} />;
  }

  if (data.items.length === 0) {
    return <EmptyState title="No public itineraries found" hint="Try another title, country, or city." />;
  }

  return (
    <>
      <p className="text-sm text-gray-600">
        {data.total} {data.total === 1 ? 'itinerary' : 'itineraries'} found.
      </p>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.items.map((trip) => (
          <li key={trip._id} className="group overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
            <Link href={`/itineraries/public/${trip._id}`} className="block">
              <TripCover title={trip.title} country={trip.country} badge="Public itinerary" />
              <div className="space-y-1 p-4">
                <h2 className="text-lg font-bold group-hover:text-blue-700">{trip.title}</h2>
                <p className="text-sm text-gray-500">📅 Starts {formatDate(trip.startDate)}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <Pagination
        page={data.page}
        totalPages={data.pages}
        basePath="/itineraries/public"
        query={filters}
      />
    </>
  );
}

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
