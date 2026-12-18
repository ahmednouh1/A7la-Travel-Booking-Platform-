import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { ErrorState } from '@/components/ErrorState';
import { FlightBookingActions } from './FlightBookingActions';

export const metadata: Metadata = { title: 'Flight booking details' };

type Booking = { _id: string; bookingReference: string; status: string; cabin: string; cabinId: string; passengerCount: number; agreedPrice: number; unitPrice: number; refundAmount?: number; cancellationPolicySnapshot?: { reason?: string }; holdExpiresAt?: string; confirmedAt?: string; passengers?: { firstName: string; lastName: string; passengerType: string; dateOfBirth: string; passportNumber: string; seat?: string; baggage?: { checkedBags: number; cabinBags: number; extraBaggageKg: number } }[]; flightId?: { _id: string; flightNumber: string; departureAirportCode: string; arrivalAirportCode: string; departureAt: string; arrivalAt: string; status: string } };
const dateTime = (value?: string) => value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'short' }).format(new Date(value)) : '—';
const money = (value: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EGP' }).format(value);

// a booking page is rendered per request, so the current time is fine here
function hasDeparted(departureAt?: string) {
  return !!departureAt && new Date(departureAt).getTime() <= Date.now();
}

export default async function FlightBookingDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser(['USER']);
  const { id } = await params;
  let booking: Booking;
  try { booking = await apiServer<Booking>('/flight-bookings/' + encodeURIComponent(id)); }
  catch (error) { return <div className="mx-auto max-w-3xl space-y-4 py-8"><Link href="/bookings/flights" className="text-sm text-blue-700 hover:underline">← My bookings</Link><ErrorState message={error instanceof Error ? error.message : 'Booking could not be loaded.'} /></div>; }
  const flight = booking.flightId;
  return <div className="mx-auto max-w-3xl space-y-6 py-8"><Link href="/bookings/flights" className="text-sm text-blue-700 hover:underline">← My flight bookings</Link>
    <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-wide text-gray-500">{booking.bookingReference}</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Flight booking</h1></div><span className="rounded-full bg-gray-100 px-3 py-1 text-sm font-semibold">{booking.status.replaceAll('_', ' ')}</span></header>
    <section className="rounded-xl border bg-white p-5"><h2 className="text-lg font-semibold">{flight?.departureAirportCode ?? '—'} → {flight?.arrivalAirportCode ?? '—'}</h2><p className="mt-1 text-sm text-gray-600">{flight?.flightNumber} · {flight?.status}</p><dl className="mt-5 grid gap-4 sm:grid-cols-2"><div><dt className="text-xs text-gray-500">Departure</dt><dd className="mt-1 text-sm">{dateTime(flight?.departureAt)}</dd></div><div><dt className="text-xs text-gray-500">Arrival</dt><dd className="mt-1 text-sm">{dateTime(flight?.arrivalAt)}</dd></div><div><dt className="text-xs text-gray-500">Cabin and passengers</dt><dd className="mt-1 text-sm">{booking.cabin.replaceAll('_', ' ')} · {booking.passengerCount}</dd></div><div><dt className="text-xs text-gray-500">Booking total</dt><dd className="mt-1 text-sm font-semibold">{money(booking.agreedPrice)}</dd></div></dl></section>
    {!!booking.passengers?.length && <section className="rounded-xl border bg-white p-5"><h2 className="font-semibold">Passengers</h2><ul className="mt-3 divide-y">{booking.passengers.map((person, index) => <li key={index} className="py-3 text-sm"><p className="font-medium">{person.firstName} {person.lastName} <span className="font-normal text-gray-500">· {person.passengerType}</span></p><p className="mt-1 text-gray-600">Date of birth: {dateTime(person.dateOfBirth).split(' at ')[0]} · Passport: {person.passportNumber}</p><p className="mt-1 text-xs text-gray-500">Seat: {person.seat ?? 'not chosen'} · Baggage: {person.baggage?.checkedBags ?? 0} checked, {person.baggage?.cabinBags ?? 0} cabin, {person.baggage?.extraBaggageKg ?? 0} extra kg</p></li>)}</ul></section>}
    {booking.status === 'CANCELLED' && <section className="rounded-xl border border-amber-300 bg-amber-50 p-5"><h2 className="font-semibold">Cancellation and refund</h2><p className="mt-1 text-sm">Refund amount: <strong>{money(booking.refundAmount ?? 0)}</strong></p><p className="mt-1 text-xs text-gray-600">{booking.cancellationPolicySnapshot?.reason === 'FLIGHT_CANCELLED_BY_AIRLINE' ? 'The airline cancelled this flight, so you get a full refund.' : 'The amount follows the airline’s cancellation policy (by days before departure).'} Check the refund status below or with the payment provider.</p></section>}
    {booking.status === 'CONFIRMED' && flight?.status !== 'CANCELLED' && !hasDeparted(flight?.departureAt) && <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-5"><div><h2 className="font-semibold">Seats</h2><p className="mt-1 text-sm text-gray-600">Choose a seat for each passenger on the seat map.</p></div><Link href={`/bookings/flights/${booking._id}/seats`} className="rounded-lg bg-blue-700 shadow-sm px-4 py-2 text-sm font-medium text-white hover:bg-blue-800">Choose seats</Link></section>}
    {booking.status === 'CONFIRMED' && flight?.status !== 'CANCELLED' && !hasDeparted(flight?.departureAt) && <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-5"><div><h2 className="font-semibold">Change flight</h2><p className="mt-1 text-sm text-gray-600">Move this booking to another flight of the same airline on this route. You pay or get back the price difference.</p></div><Link href={`/bookings/flights/${booking._id}/change`} className="rounded-md border border-blue-700 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50">Change flight</Link></section>}
    <FlightBookingActions bookingId={booking._id} status={booking.status} departed={hasDeparted(flight?.departureAt)} />
  </div>;
}
