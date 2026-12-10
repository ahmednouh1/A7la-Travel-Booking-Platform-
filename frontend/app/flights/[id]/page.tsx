import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { apiServer } from '@/lib/api.server';
import { ApiError } from '@/lib/api-error';
import { getSession } from '@/lib/session';
import { getAirports } from '@/lib/flights.server';
import {
  airlineIdOf, cabinLabel, cityLabel, dateAt, dayShift, duration, money, timeAt, zoneName,
  type Airline, type Airport, type Flight,
} from '@/lib/flights';
import { ErrorState } from '@/components/ErrorState';
import { StatusBadge } from '@/components/flights/StatusBadge';
import { Favourite } from '@/components/favourites/Favourite';
import { Loading } from '@/components/Loading';

export const metadata: Metadata = { title: 'Flight details' };

type Props = { params: Promise<{ id: string }> };

// FLT-17: flight details with cabins, seats, prices and the airline's policies. Dynamic SSR (live seat counts).
export default function FlightDetailsPage({ params }: Props) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Suspense fallback={<Loading label="Loading flight..." />}>
        <FlightDetails params={params} />
      </Suspense>
    </div>
  );
}

async function FlightDetails({ params }: Props) {
  const { id } = await params;
  let flight: Flight;
  let airports: Map<string, Airport>;
  try {
    [flight, airports] = await Promise.all([apiServer<Flight>(`/flights/${id}`), getAirports()]);
  } catch (error) {
    const missing = error instanceof ApiError && (error.status === 404 || error.status === 400);
    return (
      <>
        <BackLink />
        <ErrorState message={missing ? 'This flight does not exist.' : 'Could not load the flight. Please try again.'} />
      </>
    );
  }
  const [airline, user] = await Promise.all([
    apiServer<Airline>(`/airlines/${airlineIdOf(flight)}`).catch(() => null),
    getSession().catch(() => null),
  ]);

  const from = airports.get(flight.departureAirportCode);
  const to = airports.get(flight.arrivalAirportCode);
  const shift = dayShift(flight.departureAt, from?.timeZone, flight.arrivalAt, to?.timeZone);
  const bookable = flight.status !== 'CANCELLED' && flight.cabins.some((c) => c.availableSeats > 0);
  const canBook = !user || user.role === 'USER'; // guests are sent to login first by proxy.ts
  const baggage = airline?.baggagePolicy ?? {};
  const cancellation = airline?.cancellationPolicy ?? {};

  return (
    <>
      <BackLink />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">
            {from ? cityLabel(from.cityId) : flight.departureAirportCode} &rarr; {to ? cityLabel(to.cityId) : flight.arrivalAirportCode}
          </h1>
          <p className="text-sm text-gray-500">
            {airline?.name ?? 'Airline'} · {flight.flightNumber}
            {flight.aircraft ? ` · ${flight.aircraft}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <StatusBadge status={flight.status} />
          {flight.status !== 'CANCELLED' && <Favourite targetType="FLIGHT" targetId={flight._id} />}
        </div>
      </header>

      <section className="grid gap-4 rounded-md border p-5 sm:grid-cols-3" aria-label="Schedule">
        <Stop label="Departure" iso={flight.departureAt} airport={from} code={flight.departureAirportCode} />
        <div className="self-center text-center text-sm text-gray-500">
          <p>{duration(flight.departureAt, flight.arrivalAt)}</p>
          <div className="my-1 border-t" />
          <p>Direct{shift > 0 ? ` · arrives +${shift} day` : ''}</p>
        </div>
        <Stop label="Arrival" iso={flight.arrivalAt} airport={to} code={flight.arrivalAirportCode} />
      </section>

      <section className="space-y-3" aria-labelledby="cabins-title">
        <h2 id="cabins-title" className="text-lg font-semibold">
          Cabins
        </h2>
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600 dark:bg-gray-900">
              <tr>
                <th className="p-3">Cabin</th>
                <th className="p-3">Price per passenger</th>
                <th className="p-3">Seats left</th>
              </tr>
            </thead>
            <tbody>
              {flight.cabins.map((cabin) => (
                <tr key={cabin.cabinId} className="border-t">
                  <td className="p-3 font-medium">{cabinLabel(cabin.cabin)}</td>
                  <td className="p-3">{money(cabin.price)}</td>
                  <td className={`p-3 ${cabin.availableSeats === 0 ? 'text-red-600' : ''}`}>
                    {cabin.availableSeats === 0 ? 'Sold out' : `${cabin.availableSeats} of ${cabin.totalSeats}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1 rounded-md border p-4 text-sm">
          <h2 className="font-semibold">Baggage</h2>
          <p>Cabin bag: {baggage.cabinBaggageKg ?? 0} kg</p>
          <p>Checked bag: {baggage.checkedBaggageKg ?? 0} kg included</p>
          <p>Extra baggage: {money(Number(baggage.extraBaggagePrice ?? 0))} per bag</p>
        </div>
        <div className="space-y-1 rounded-md border p-4 text-sm">
          <h2 className="font-semibold">Cancellation</h2>
          {cancellation.refundable ? (
            <>
              <p>Refundable if cancelled at least {cancellation.deadlineHours ?? 0} hours before departure.</p>
              <p>Cancellation fee: {money(Number(cancellation.fee ?? 0))}</p>
            </>
          ) : (
            <p>Non-refundable: no refund after payment.</p>
          )}
        </div>
      </section>

      {bookable && canBook ? (
        <Link href={`/flights/${flight._id}/book`} className="inline-block rounded-md bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700">
          {user ? 'Book this flight' : 'Log in to book'}
        </Link>
      ) : (
        <p className="text-sm text-gray-500">
          {!bookable ? 'This flight cannot be booked (cancelled or sold out).' : 'Only traveler accounts can book flights.'}
        </p>
      )}
    </>
  );
}

function Stop({ label, iso, airport, code }: { label: string; iso: string; airport?: Airport; code: string }) {
  return (
    <div>
      <p className="text-xs uppercase text-gray-500">{label}</p>
      <p className="text-2xl font-semibold">{timeAt(iso, airport?.timeZone)}</p>
      <p className="text-sm">{dateAt(iso, airport?.timeZone)}</p>
      <p className="text-sm text-gray-500">
        {airport?.name ?? code} ({code})
      </p>
      <p className="text-xs text-gray-400">Local time ({zoneName(iso, airport?.timeZone)})</p>
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/flights/search" className="text-sm text-blue-600 hover:underline">
      &larr; Search flights
    </Link>
  );
}
