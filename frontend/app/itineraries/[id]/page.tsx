import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { ApiError } from '@/lib/api-error';
import type { Itinerary } from '@/lib/itinerary-types';
import { Loading } from '@/components/Loading';
import { ErrorState } from '@/components/ErrorState';
import { EmptyState } from '@/components/EmptyState';
import { DownloadItineraryPdf } from './DownloadItineraryPdf';
import { DayTimeline } from '@/components/itineraries/DayTimeline';

export const metadata: Metadata = { title: 'Itinerary' };

// ITN-03: Dynamic SSR. Private data, owner only (the backend returns 404 to anyone else).
export default function ItineraryPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Loading label="Loading itinerary..." />}>
      <ItineraryContent params={params} />
    </Suspense>
  );
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

async function ItineraryContent({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;

  let trip: Itinerary;
  try {
    trip = await apiServer<Itinerary>(`/itineraries/${id}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    return <ErrorState message="Could not load this itinerary. Please try again." />;
  }

  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#081230] via-[#14307a] to-[#0e7a6f] p-7 text-white shadow-lg sm:p-9">
        <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-amber-300/20 blur-2xl" aria-hidden="true" />
        <Link href="/itineraries" className="relative text-sm font-medium text-blue-100 hover:text-white hover:underline">
          ← My itineraries
        </Link>
        <div className="relative mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Itinerary · {trip.country}</p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">{trip.title}</h1>
            <ul className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
              <li className="rounded-full bg-white/15 px-3 py-1 backdrop-blur">📅 Starts {formatDate(trip.startDate)}</li>
              <li className="rounded-full bg-white/15 px-3 py-1 backdrop-blur">🗓️ {trip.days.length} day{trip.days.length === 1 ? '' : 's'}</li>
              <li className="rounded-full bg-white/15 px-3 py-1 backdrop-blur">{trip.isPublic ? '🌍 Public' : '🔒 Private'}</li>
            </ul>
          </div>
          <div className="flex flex-wrap gap-2 [&_button]:border-white/30 [&_button]:bg-white/10 [&_button]:text-white [&_button:hover]:bg-white/20">
            <DownloadItineraryPdf itineraryId={trip._id} title={trip.title} />
            <Link href={`/itineraries/${trip._id}/edit`} className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-gray-950 shadow-sm hover:bg-amber-300">
              Edit itinerary
            </Link>
          </div>
        </div>
      </header>

      {trip.days.length === 0 ? (
        <EmptyState title="No days yet" hint="Open the editor to add your first day." />
      ) : (
        <DayTimeline days={trip.days} costsTitle="Budget" />
      )}
    </div>
  );
}
