import type { Metadata } from 'next';
import { cacheLife } from 'next/cache';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { ApiError } from '@/lib/api-error';
import { apiPublicServer } from '@/lib/api.server';
import type { PublicItinerary } from '@/lib/itinerary-types';
import { CloneItineraryButton } from './CloneItineraryButton';
import { Favourite } from '@/components/favourites/Favourite';
import { DayTimeline } from '@/components/itineraries/DayTimeline';

const isMongoId = (id: string) => /^[0-9a-fA-F]{24}$/.test(id);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!isMongoId(id)) return { title: 'Public itinerary not found' };

  try {
    const trip = await getPublicItinerary(id);
    const title = `${trip.title} in ${trip.country}`;
    const description = `Explore ${trip.title} in ${trip.country}, starting ${trip.startDate.slice(0, 10)}. See its activities, estimated costs, and intercity transport details.`;
    return {
      title,
      description,
      openGraph: { title: `${title} | A7la Travel`, description, type: 'website' },
    };
  } catch (error) {
    if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
      return { title: 'Public itinerary not found' };
    }
    throw error;
  }
}

export default function PublicItineraryPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Loading label="Loading public itinerary..." />}>
      <PublicItineraryContent params={params} />
    </Suspense>
  );
}

async function PublicItineraryContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let trip: PublicItinerary;
  try {
    trip = await getPublicItinerary(id);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    return <ErrorState message={error instanceof ApiError ? error.message : 'Could not load this itinerary.'} />;
  }

  return (
    <article className="space-y-6">
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#081230] via-[#14307a] to-[#0e7a6f] p-7 text-white shadow-lg sm:p-9">
        <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-amber-300/20 blur-2xl" aria-hidden="true" />
        <Link href="/itineraries/public" className="relative text-sm font-medium text-blue-100 hover:text-white hover:underline">
          ← Explore itineraries
        </Link>
        <div className="relative mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Shared trip · {trip.country}</p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">{trip.title}</h1>
            <ul className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
              <li className="rounded-full bg-white/15 px-3 py-1 backdrop-blur">📅 Starts {formatDate(trip.startDate)}</li>
              <li className="rounded-full bg-white/15 px-3 py-1 backdrop-blur">🗓️ {trip.days.length} day{trip.days.length === 1 ? '' : 's'}</li>
              <li className="rounded-full bg-white/15 px-3 py-1 backdrop-blur">
                👤 {trip.attribution.isClone ? 'Originally created by' : 'Shared by'} {trip.attribution.authorName ?? 'an unavailable author'}
              </li>
            </ul>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-md bg-white text-gray-900 shadow-sm">
              <Favourite targetType="ITINERARY" targetId={trip._id} />
            </span>
            <CloneItineraryButton itineraryId={trip._id} />
          </div>
        </div>
      </header>

      {trip.days.length === 0 ? (
        <EmptyState title="This itinerary has no days yet" />
      ) : (
        <DayTimeline days={trip.days} />
      )}
      {trip.transportCosts.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-bold">🚆 Intercity transport costs</h2>
          <ul className="space-y-2 text-sm">
            {trip.transportCosts.map((cost) => (
              <li key={cost._id} className="rounded-md bg-gray-50 p-3">
                <p className="font-medium">{cost.fromCity} to {cost.toCity} · {cost.mode}</p>
                <p className="text-gray-600">
                  {cost.amount} {cost.currency}{cost.notes ? ` · ${cost.notes}` : ''}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

async function getPublicItinerary(id: string) {
  'use cache';
  cacheLife('hours');
  return apiPublicServer<PublicItinerary>(`/itineraries/public/${id}`);
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
