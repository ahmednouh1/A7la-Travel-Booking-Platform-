import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import type { ItinerarySummary, Paginated } from '@/lib/itinerary-types';
import { Loading } from '@/components/Loading';
import { ErrorState } from '@/components/ErrorState';
import { EmptyState } from '@/components/EmptyState';
import { Pagination } from '@/components/Pagination';
import { CreateItineraryForm } from './CreateItineraryForm';
import { DeleteItineraryButton } from './DeleteItineraryButton';

export const metadata: Metadata = { title: 'My itineraries' };

// ITN-01 / ITN-03: Dynamic SSR, the list belongs to the logged-in user.
export default function ItinerariesPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold tracking-tight">My itineraries</h1>
      <CreateItineraryForm />
      <Suspense fallback={<Loading label="Loading your itineraries..." />}>
        <ItineraryList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ItineraryList({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireUser();
  const page = Math.max(1, Number((await searchParams).page) || 1);

  let data: Paginated<ItinerarySummary>;
  try {
    data = await apiServer<Paginated<ItinerarySummary>>(`/itineraries?page=${page}&limit=9`);
  } catch {
    return <ErrorState message="Could not load your itineraries. Please try again." />;
  }

  if (data.items.length === 0) {
    return <EmptyState title="No itineraries yet" hint="Create your first trip above." />;
  }

  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.items.map((trip) => (
          <li key={trip._id} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <Link href={`/itineraries/${trip._id}`} className="block space-y-1">
              <h2 className="font-semibold">{trip.title}</h2>
              <p className="text-sm text-gray-500">
                {trip.country} - starts {new Date(trip.startDate).toLocaleDateString()}
              </p>
              <span className="inline-block rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
                {trip.isPublic ? 'Public' : 'Private'}
              </span>
            </Link>
            <div className="mt-3 flex justify-end">
              <DeleteItineraryButton itineraryId={trip._id} title={trip.title} />
            </div>
          </li>
        ))}
      </ul>
      <Pagination page={data.page} totalPages={data.pages} basePath="/itineraries" />
    </>
  );
}
