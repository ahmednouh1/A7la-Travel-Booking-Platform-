import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { ErrorState } from '@/components/ErrorState';
import { SeatPicker, type SeatMap } from './SeatPicker';

export const metadata: Metadata = { title: 'Choose seats' };

// FLT-28 (optional): seat map of my cabin. Dynamic SSR (my booking), the picker is a Client Component.
export default async function ChooseSeatsPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser(['USER']);
  const { id } = await params;
  const back = (
    <Link href={`/bookings/flights/${encodeURIComponent(id)}`} className="text-sm text-blue-700 hover:underline">
      ← Back to the booking
    </Link>
  );

  let map: SeatMap;
  try {
    map = await apiServer<SeatMap>(`/flight-bookings/${encodeURIComponent(id)}/seats`);
  } catch (error) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-8">
        {back}
        <ErrorState message={error instanceof Error ? error.message : 'The seat map could not be loaded.'} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-8">
      {back}
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Choose seats</h1>
        <p className="mt-1 text-sm text-gray-600">
          {map.flight.flightNumber} · {map.flight.departureAirportCode} → {map.flight.arrivalAirportCode} ·{' '}
          {map.cabin.replaceAll('_', ' ').toLowerCase()} · booking {map.bookingReference}
        </p>
      </header>
      <SeatPicker initial={map} />
    </div>
  );
}
