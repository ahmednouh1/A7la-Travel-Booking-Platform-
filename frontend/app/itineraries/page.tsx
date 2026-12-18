import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/PageHeader';
import { TripCover } from '@/components/itineraries/TripCover';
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
      <PageHeader eyebrow="Plan your trips" title="My itineraries" description="Plan day by day, attach your bookings, track the budget, then share it or download it as a PDF." />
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
          <li key={trip._id} className="group flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
            <Link href={`/itineraries/${trip._id}`} className="block flex-1">
              <TripCover title={trip.title} country={trip.country} badge={trip.isPublic ? '🌍 Public' : '🔒 Private'} />
              <div className="space-y-1 p-4">
                <h2 className="text-lg font-bold group-hover:text-blue-700">{trip.title}</h2>
                <p className="text-sm text-gray-500">📅 Starts {new Date(trip.startDate).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</p>
              </div>
            </Link>
            <div className="flex justify-end border-t border-gray-100 px-4 py-3">
              <DeleteItineraryButton itineraryId={trip._id} title={trip.title} />
            </div>
          </li>
        ))}
      </ul>
      <Pagination page={data.page} totalPages={data.pages} basePath="/itineraries" />
    </>
  );
}
