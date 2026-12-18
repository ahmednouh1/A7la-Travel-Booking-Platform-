import type { Metadata } from 'next';
import { Suspense } from 'react';
import { apiServer } from '@/lib/api.server';
import { requireAirlineId } from '@/lib/airline-mod.server';
import type { Airline } from '@/lib/flights';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { NoAirline } from './NoAirline';
import { AirlineProfileForm } from './AirlineProfileForm';

export const metadata: Metadata = { title: 'Airline dashboard' };

// FLT-01: the moderator edits the profile of their own airline. Dynamic SSR.
export default function AirlineProfilePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const airlineId = await requireAirlineId();
  if (!airlineId) return <NoAirline />;
  let airline: Airline;
  try {
    airline = await apiServer<Airline>(`/airlines/${airlineId}`);
  } catch {
    return <ErrorState message="Could not load your airline." />;
  }
  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{airline.name}</h1>
        <p className="text-sm text-gray-500">
          Code {airline.code}
          {airline.isActive === false && <span className="ml-2 rounded bg-red-100 px-1.5 text-xs text-red-800">Deactivated by admin</span>}
        </p>
      </div>
      <AirlineProfileForm airline={airline} />
    </div>
  );
}
