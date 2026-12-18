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
import type { Day, PublicItinerary } from '@/lib/itinerary-types';
import { CloneItineraryButton } from './CloneItineraryButton';
import { Favourite } from '@/components/favourites/Favourite';
import { ActivityImageGallery } from '../../ActivityImageGallery';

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
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Link href="/itineraries/public" className="text-sm text-blue-700 hover:underline">
            Explore itineraries
          </Link>
          <h1 className="text-3xl font-bold tracking-tight">{trip.title}</h1>
          <p className="text-sm text-gray-600">
            {trip.country} · starts {formatDate(trip.startDate)}
          </p>
          <p className="text-sm text-gray-600">
            {trip.attribution.isClone ? 'Originally created by' : 'Shared by'}{' '}
            {trip.attribution.authorName ?? 'an unavailable author'}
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
      {trip.transportCosts.length > 0 && (
        <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <h2 className="font-semibold">Intercity transport costs</h2>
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

function PublicDay({ day }: { day: Day }) {
  return (
    <li className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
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
              <li key={activity._id} className="space-y-2 py-1">
                <div>
                  {activity.startTime && `${activity.startTime} `}
                  {activity.title}
                  {activity.location && ` · ${activity.location}`}
                  {activity.description && <p className="text-gray-600">{activity.description}</p>}
                </div>
                <ActivityImageGallery activityTitle={activity.title} images={activity.images} />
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
