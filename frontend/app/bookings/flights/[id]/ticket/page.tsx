import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { ErrorState } from '@/components/ErrorState';
import { PrintButton } from './PrintButton';

export const metadata: Metadata = { title: 'Flight e-ticket' };

type Ticket = { ticketType: string; bookingReference: string; passengerNames: string[]; passengerSeats?: { name: string; seat: string | null }[]; cabin: string; passengerCount: number; agreedPrice: number; issuedAt?: string; flight?: { flightNumber: string; departureAirportCode: string; arrivalAirportCode: string; departureAt: string; arrivalAt: string } };
const dateTime = (value?: string) => value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'short' }).format(new Date(value)) : '—';
const money = (value: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EGP' }).format(value);

export default async function FlightTicketPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser(['USER']);
  const { id } = await params;
  let ticket: Ticket;
  try { ticket = await apiServer<Ticket>('/flight-bookings/' + encodeURIComponent(id) + '/e-ticket'); }
  catch (error) { return <div className="mx-auto max-w-3xl space-y-4 py-8"><Link href={'/bookings/flights/' + id} className="text-sm text-blue-700 hover:underline">← Booking details</Link><ErrorState message={error instanceof Error ? error.message : 'E-ticket is only available for confirmed bookings.'} /></div>; }
  return <div className="mx-auto max-w-3xl space-y-5 py-8 print:max-w-none print:py-0"><div className="flex flex-wrap items-center justify-between gap-3 print:hidden"><Link href={'/bookings/flights/' + id} className="text-sm text-blue-700 hover:underline">← Booking details</Link><PrintButton /></div>
    <article className="rounded-2xl border-2 border-dashed border-blue-300 bg-white p-6 sm:p-10"><div className="flex flex-wrap items-start justify-between gap-4 border-b pb-5"><div><p className="text-xs font-semibold tracking-[0.2em] text-blue-700">A7LA TRAVEL · {ticket.ticketType}</p><h1 className="mt-2 text-2xl font-bold">Passenger e-ticket</h1></div><div className="text-right"><p className="text-xs text-gray-500">BOOKING REFERENCE</p><p className="mt-1 font-mono text-xl font-bold">{ticket.bookingReference}</p></div></div>
      <div className="grid gap-5 border-b py-6 sm:grid-cols-2"><div><p className="text-xs text-gray-500">FLIGHT</p><p className="mt-1 text-lg font-semibold">{ticket.flight?.flightNumber ?? '—'}</p><p className="text-sm text-gray-600">{ticket.flight?.departureAirportCode ?? '—'} → {ticket.flight?.arrivalAirportCode ?? '—'}</p></div><div><p className="text-xs text-gray-500">CABIN</p><p className="mt-1 font-semibold">{ticket.cabin.replaceAll('_', ' ')}</p><p className="text-sm text-gray-600">{ticket.passengerCount} passenger{ticket.passengerCount === 1 ? '' : 's'}</p></div><div><p className="text-xs text-gray-500">DEPARTURE</p><p className="mt-1 text-sm">{dateTime(ticket.flight?.departureAt)}</p></div><div><p className="text-xs text-gray-500">ARRIVAL</p><p className="mt-1 text-sm">{dateTime(ticket.flight?.arrivalAt)}</p></div></div>
      <div className="border-b py-5"><h2 className="font-semibold">Passengers</h2><ul className="mt-2 list-inside list-decimal text-sm">{ticket.passengerNames.map((name, index) => <li key={index} className="py-1">{name}{ticket.passengerSeats?.[index]?.seat ? <span className="text-gray-600"> · Seat {ticket.passengerSeats[index].seat}</span> : null}</li>)}</ul></div><div className="flex flex-wrap justify-between gap-3 pt-5 text-sm"><p>Issued {dateTime(ticket.issuedAt)}</p><p>Total paid: <strong>{money(ticket.agreedPrice)}</strong></p></div>
    </article><p className="text-center text-xs text-gray-500 print:hidden">Present this ticket and valid travel documents at check-in.</p>
  </div>;
}
