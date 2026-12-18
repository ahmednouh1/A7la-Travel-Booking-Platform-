import type { Metadata } from 'next';
import { Suspense } from 'react';
import { apiServer } from '@/lib/api.server';
import { requireAirlineId } from '@/lib/airline-mod.server';
import type { Airline } from '@/lib/flights';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { NoAirline } from '../NoAirline';
import { PoliciesForm } from './PoliciesForm';

export const metadata: Metadata = { title: 'Baggage & cancellation' };

// FLT-08 / FLT-09: the airline's baggage and cancellation policies. Dynamic SSR.
export default function PoliciesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const airlineId = await requireAirlineId();
  if (!airlineId) return <NoAirline />;
  const airline = await apiServer<Airline>(`/airlines/${airlineId}`).catch(() => null);
  if (!airline) return <ErrorState message="Could not load your airline." />;
  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-3xl font-bold tracking-tight">Baggage &amp; cancellation policies</h1>
      <p className="text-sm text-gray-500">Travelers see these on every flight page. Refunds are calculated from the cancellation policy.</p>
      <PoliciesForm airlineId={airline._id} baggage={airline.baggagePolicy ?? {}} cancellation={airline.cancellationPolicy ?? {}} />
    </div>
  );
}
