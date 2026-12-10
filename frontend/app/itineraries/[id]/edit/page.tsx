import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { ApiError } from '@/lib/api-error';
import type { Itinerary } from '@/lib/itinerary-types';
import { Loading } from '@/components/Loading';
import { ErrorState } from '@/components/ErrorState';
import { ItineraryEditor } from './ItineraryEditor';

export const metadata: Metadata = { title: 'Edit itinerary' };

// ITN-05..10: SSR loads the data, the client editor handles the interaction.
export default function EditItineraryPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Loading label="Loading editor..." />}>
      <EditContent params={params} />
    </Suspense>
  );
}

async function EditContent({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;

  let trip: Itinerary;
  try {
    trip = await apiServer<Itinerary>(`/itineraries/${id}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    return <ErrorState message="Could not load this itinerary. Please try again." />;
  }
  return <ItineraryEditor trip={trip} />;
}
