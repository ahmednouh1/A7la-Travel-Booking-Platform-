import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { ErrorState } from '@/components/ErrorState';
import { ChangeFlight, type ChangeOptions } from './ChangeFlight';

export const metadata: Metadata = { title: 'Change flight' };

// FLT-27 (optional): change a confirmed booking to another flight. Dynamic SSR (my booking) + Client Component.
export default async function ChangeFlightPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser(['USER']);
  const { id } = await params;
  const back = (
    <Link href={`/bookings/flights/${encodeURIComponent(id)}`} className="text-sm text-blue-700 hover:underline">
      ← Back to the booking
    </Link>
  );

  let data: ChangeOptions;
  try {
    data = await apiServer<ChangeOptions>(`/flight-bookings/${encodeURIComponent(id)}/change-options`);
  } catch (error) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-8">
        {back}
        <ErrorState message={error instanceof Error ? error.message : 'The flight options could not be loaded.'} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-8">
      {back}
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Change flight</h1>
        <p className="mt-1 text-sm text-gray-600">
          Booking {data.bookingReference} · {data.cabin.replaceAll('_', ' ').toLowerCase()} · {data.passengerCount}{' '}
          passenger{data.passengerCount === 1 ? '' : 's'}
        </p>
      </header>
      <ChangeFlight initial={data} />
    </div>
  );
}
