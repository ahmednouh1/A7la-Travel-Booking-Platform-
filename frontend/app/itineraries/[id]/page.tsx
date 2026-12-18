import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { ApiError } from '@/lib/api-error';
import type { Day, Itinerary } from '@/lib/itinerary-types';
import { Loading } from '@/components/Loading';
import { ErrorState } from '@/components/ErrorState';
import { EmptyState } from '@/components/EmptyState';
import { DownloadItineraryPdf } from './DownloadItineraryPdf';
import { ActivityImageGallery } from '../ActivityImageGallery';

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
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{trip.title}</h1>
          <p className="text-sm text-gray-500">
            {trip.country} - starts {formatDate(trip.startDate)} - {trip.isPublic ? 'Public' : 'Private'}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/itineraries" className="rounded-md border px-4 py-2 text-sm hover:bg-gray-100 hover:text-black">
            Back
          </Link>
          <div className="flex flex-wrap gap-2">
            <DownloadItineraryPdf itineraryId={trip._id} title={trip.title} />
            <Link href={`/itineraries/${trip._id}/edit`} className="rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm text-white">
              Edit itinerary
            </Link>
          </div>
        </div>
      </header>

      {trip.days.length === 0 ? (
        <EmptyState title="No days yet" hint="Open the editor to add your first day." />
      ) : (
        <ol className="space-y-4">
          {trip.days.map((day) => (
            <DayCard key={day._id} day={day} />
          ))}
        </ol>
      )}
    </div>
  );
}

function DayCard({ day }: { day: Day }) {
  return (
    <li className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div>
        <h2 className="font-semibold">
          Day {day.dayNumber}: {day.city}
        </h2>
        <p className="text-sm text-gray-500">{formatDate(day.date)}</p>
        {day.notes && <p className="mt-1 text-sm">{day.notes}</p>}
      </div>

      <div>
        <h3 className="text-sm font-medium">Activities</h3>
        {day.activities.length === 0 ? (
          <p className="text-sm text-gray-500">None yet.</p>
        ) : (
          <ul className="list-disc pl-5 text-sm">
            {day.activities.map((activity) => (
              <li key={activity._id} className="space-y-2 py-1">
                <p>
                  {activity.startTime && `${activity.startTime} `}
                  {activity.title}
                  {activity.location && ` (${activity.location})`}
                </p>
                <ActivityImageGallery activityTitle={activity.title} images={activity.images} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {day.budgets.length > 0 && (
        <div>
          <h3 className="text-sm font-medium">Budget</h3>
          <ul className="text-sm text-gray-600">
            {day.budgets.map((entry) => (
              <li key={entry._id}>
                {entry.category.replace('_', ' ')}: {entry.amount} {entry.currency}
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}
