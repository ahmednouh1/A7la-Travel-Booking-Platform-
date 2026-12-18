import type { Metadata } from 'next';
import { Suspense } from 'react';
import { requireAirlineId } from '@/lib/airline-mod.server';
import { getAirports } from '@/lib/flights.server';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { NoAirline } from '../../NoAirline';
import { FlightForm } from '../FlightForm';

export const metadata: Metadata = { title: 'New flight' };

// FLT-03 / FLT-04: create a flight with its cabins. Dynamic SSR + Client Component form.
export default function NewFlightPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const airlineId = await requireAirlineId();
  if (!airlineId) return <NoAirline />;
  const airports = await getAirports().catch(() => null);
  if (!airports) return <ErrorState message="Could not load airports." />;
  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-3xl font-bold tracking-tight">New flight</h1>
      <FlightForm airlineId={airlineId} airports={[...airports.values()]} />
    </div>
  );
}
