import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { ErrorState } from '@/components/ErrorState';
import { BookingWizard } from './BookingWizard';

export const metadata: Metadata = { title: 'Book a flight' };
export const dynamic = 'force-dynamic';

type Cabin = { cabinId: string; cabin: string; price: number; availableSeats: number };
type Flight = {
  _id: string;
  flightNumber: string;
  departureAirportCode: string;
  arrivalAirportCode: string;
  departureAt: string;
  arrivalAt: string;
  status: string;
  cabins: Cabin[];
};

export default async function BookFlightPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser(['USER']);
  const { id } = await params;
  let flight: Flight;
  try {
    flight = await apiServer<Flight>('/flights/' + encodeURIComponent(id));
  } catch (error) {
    return <div className="mx-auto max-w-3xl space-y-4 py-8"><Link href="/flights/search" className="text-sm text-blue-700 hover:underline">← Back to flights</Link><ErrorState message={error instanceof Error ? error.message : 'We could not load this flight.'} /></div>;
  }
  const cabins = (flight.cabins ?? []).filter((cabin) => cabin.availableSeats > 0);
  if (flight.status === 'CANCELLED' || cabins.length === 0) {
    return <div className="mx-auto max-w-3xl space-y-4 py-8"><h1 className="text-2xl font-semibold">This flight is unavailable</h1><p className="text-sm text-gray-600">It may be cancelled or have no seats left.</p><Link href="/flights/search" className="text-blue-700 hover:underline">Search other flights</Link></div>;
  }
  return <BookingWizard flight={flight} cabins={cabins} />;
}
