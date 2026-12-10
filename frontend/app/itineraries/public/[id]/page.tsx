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
import type { Day, Itinerary } from '@/lib/itinerary-types';
import { CloneItineraryButton } from './CloneItineraryButton';

import { Favourite } from '@/components/favourites/Favourite';
export const metadata: Metadata = { title: 'Public itinerary' };

export default function PublicItineraryPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Loading label="Loading public itinerary..." />}>
      <PublicItineraryContent params={params} />
    </Suspense>
  );
}

async function PublicItineraryContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let trip: Itinerary;
  try {
    trip = await getPublicItinerary(id);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    return <ErrorState message={error instanceof ApiError ? error.message : 'Could not load this itinerary.'} />;
  }

  return (
    <article className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Link href="/itineraries/public" className="text-sm text-blue-700 hover:underline">
            Explore itineraries
          </Link>
          <h1 className="text-2xl font-semibold">{trip.title}</h1>
          <p className="text-sm text-gray-600">
            {trip.country} · starts {formatDate(trip.startDate)}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Favourite targetType="ITINERARY" targetId={trip._id} />
          <CloneItineraryButton itineraryId={trip._id} />
        </div>
      </header>

      {trip.days.length === 0 ? (
        <EmptyState title="This itinerary has no days yet" />
      ) : (
        <ol className="space-y-4">
          {trip.days.map((day) => <PublicDay key={day._id} day={day} />)}
        </ol>
      )}
    </article>
  );
}

async function getPublicItinerary(id: string) {
  'use cache';
  cacheLife('hours');
  return apiPublicServer<Itinerary>(`/itineraries/public/${id}`);
}

function PublicDay({ day }: { day: Day }) {
  return (
    <li className="space-y-3 rounded-md border p-4">
      <header>
        <h2 className="font-semibold">Day {day.dayNumber}: {day.city}</h2>
        <p className="text-sm text-gray-500">{formatDate(day.date)}</p>
        {day.notes && <p className="mt-1 text-sm">{day.notes}</p>}
      </header>
      <section>
        <h3 className="text-sm font-medium">Activities</h3>
        {day.activities.length === 0 ? (
          <p className="text-sm text-gray-500">No activities planned.</p>
        ) : (
          <ul className="list-disc pl-5 text-sm">
            {day.activities.map((activity) => (
              <li key={activity._id}>
                {activity.startTime && `${activity.startTime} `}
                {activity.title}
                {activity.location && ` · ${activity.location}`}
                {activity.description && <p className="text-gray-600">{activity.description}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
      {day.budgets.length > 0 && (
        <section>
          <h3 className="text-sm font-medium">Estimated costs</h3>
          <ul className="text-sm text-gray-600">
            {day.budgets.map((entry) => (
              <li key={entry._id}>
                {entry.category.replace('_', ' ')}: {entry.amount} {entry.currency}
                {entry.description && ` · ${entry.description}`}
              </li>
            ))}
          </ul>
        </section>
      )}
    </li>
  );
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
