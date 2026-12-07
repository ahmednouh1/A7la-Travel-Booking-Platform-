import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';

export const metadata: Metadata = { title: 'My flight bookings' };
export const dynamic = 'force-dynamic';

type Booking = { _id: string; bookingReference: string; status: string; cabin: string; passengerCount: number; agreedPrice: number; createdAt?: string; flightId?: { _id: string; flightNumber: string; departureAirportCode: string; arrivalAirportCode: string; departureAt: string } };
const dateTime = (value?: string) => value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'Flight details unavailable';
const money = (value: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(value);

export default async function FlightBookingsPage() {
  await requireUser(['USER']);
  let bookings: Booking[];
  try { bookings = await apiServer<Booking[]>('/flight-bookings'); }
  catch (error) { return <div className="mx-auto max-w-4xl space-y-4 py-8"><h1 className="text-2xl font-semibold">My flight bookings</h1><ErrorState message={error instanceof Error ? error.message : 'Bookings could not be loaded.'} /></div>; }
  return <div className="mx-auto max-w-4xl space-y-6 py-8"><header><p className="text-sm font-medium text-blue-700">YOUR TRIPS</p><h1 className="mt-1 text-2xl font-semibold">My flight bookings</h1></header>
    {bookings.length === 0 ? <EmptyState title="No flight bookings yet" hint="Your held and completed bookings will appear here." action={<Link className="rounded-md bg-blue-700 px-4 py-2 text-sm text-white" href="/flights/search">Find a flight</Link>} /> :
      <div className="space-y-3">{bookings.map((booking) => <Link key={booking._id} href={'/bookings/flights/' + booking._id} className="block rounded-xl border bg-white p-5 transition hover:border-blue-400 hover:shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-wide text-gray-500">{booking.bookingReference}</p><h2 className="mt-1 text-lg font-semibold">{booking.flightId?.departureAirportCode ?? '—'} → {booking.flightId?.arrivalAirportCode ?? '—'}</h2><p className="mt-1 text-sm text-gray-600">{booking.flightId?.flightNumber} · {dateTime(booking.flightId?.departureAt)}</p></div><span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold">{booking.status.replaceAll('_', ' ')}</span></div><p className="mt-4 text-sm text-gray-600">{booking.passengerCount} passenger{booking.passengerCount === 1 ? '' : 's'} · {booking.cabin.replaceAll('_', ' ')} <strong className="float-right text-gray-900">{money(booking.agreedPrice)}</strong></p></Link>)}</div>}
  </div>;
}
