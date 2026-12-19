import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { apiServer } from '@/lib/api.server';
import { requireAirlineId } from '@/lib/airline-mod.server';
import { getAirports } from '@/lib/flights.server';
import { airlineIdOf, cabinLabel, money, type Airport, type Flight } from '@/lib/flights';
import { formatDate } from '@/lib/format';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { StatusBadge } from '@/components/flights/StatusBadge';
import { NoAirline } from '../../NoAirline';
import { FlightForm } from '../FlightForm';
import { CancelFlightButton } from '../CancelFlightButton';
import { CabinsEditor } from './CabinsEditor';
import { PUBLIC_API_URL } from '@/lib/api-url';

export const metadata: Metadata = { title: 'Manage flight' };

type Props = { params: Promise<{ id: string }> };

type FlightBookings = {
  totalBookings: number;
  confirmedBookings: number;
  confirmedPassengers: number;
  bookings: {
    _id: string;
    bookingReference: string;
    status: string;
    cabin: string;
    passengerCount: number;
    agreedPrice: number;
    passengers: { firstName: string; lastName: string; passengerType: string }[];
    createdAt: string;
  }[];
};

const API_URL = PUBLIC_API_URL; // the export link is opened by the browser (needs the login cookie)

// FLT-04 / FLT-05 / FLT-06 / FLT-29: one flight of the moderator's airline. Dynamic SSR + Client Components.
export default function ManageFlightPage({ params }: Props) {
  return (
    <Suspense fallback={<Loading label="Loading flight..." />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Props) {
  const airlineId = await requireAirlineId();
  if (!airlineId) return <NoAirline />;
  const { id } = await params;

  let flight: Flight;
  let airports: Map<string, Airport>;
  try {
    [flight, airports] = await Promise.all([apiServer<Flight>(`/flights/${id}`), getAirports()]);
  } catch {
    return <ErrorState message="Flight not found." />;
  }
  // The backend refuses other airlines' flights too; this just shows a clear message.
  if (airlineIdOf(flight) !== airlineId) return <ErrorState message="This flight belongs to another airline." />;
  const bookings = await apiServer<FlightBookings>(`/flights/${id}/bookings`).catch(() => null);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/moderator/airline/flights" className="text-sm text-blue-600 hover:underline">
            &larr; All flights
          </Link>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">
            {flight.flightNumber}: {flight.departureAirportCode} &rarr; {flight.arrivalAirportCode}
          </h1>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <StatusBadge status={flight.status} />
          {flight.status !== 'CANCELLED' && <CancelFlightButton flightId={flight._id} flightNumber={flight.flightNumber} />}
        </div>
      </div>

      {flight.status === 'CANCELLED' ? (
        <p className="text-sm text-gray-500">This flight is cancelled, so its schedule and cabins can no longer be changed.</p>
      ) : (
        <>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">Schedule</h2>
            <FlightForm airlineId={airlineId} airports={[...airports.values()]} flight={flight} />
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">Cabins, prices and seats</h2>
            <CabinsEditor flightId={flight._id} cabins={flight.cabins} />
          </section>
        </>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Bookings</h2>
          {/* Plain link: the browser sends the login cookie and downloads the CSV (FLT-29) */}
          <a href={`${API_URL}/flights/${flight._id}/passengers/export`} className="rounded-md border px-3 py-1.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-800">
            Export passengers (CSV)
          </a>
        </div>
        {!bookings ? (
          <ErrorState message="Could not load the bookings." />
        ) : bookings.totalBookings === 0 ? (
          <EmptyState title="No bookings yet" />
        ) : (
          <>
            <p className="text-sm text-gray-500">
              {bookings.confirmedBookings} confirmed booking(s) · {bookings.confirmedPassengers} confirmed passenger(s)
            </p>
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-gray-600 dark:bg-gray-900">
                  <tr>
                    <th className="p-3">Reference</th>
                    <th className="p-3">Passengers</th>
                    <th className="p-3">Cabin</th>
                    <th className="p-3">Paid</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Booked</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.bookings.map((b) => (
                    <tr key={b._id} className="border-t align-top">
                      <td className="p-3 font-mono">{b.bookingReference}</td>
                      <td className="p-3">
                        {b.passengers.length
                          ? b.passengers.map((p, i) => (
                              <div key={i}>
                                {p.firstName} {p.lastName} <span className="text-xs text-gray-500">({p.passengerType.toLowerCase()})</span>
                              </div>
                            ))
                          : `${b.passengerCount} (details pending)`}
                      </td>
                      <td className="p-3">{cabinLabel(b.cabin)}</td>
                      <td className="p-3">{money(b.agreedPrice)}</td>
                      <td className="p-3">{b.status.replace('_', ' ').toLowerCase()}</td>
                      <td className="p-3">{formatDate(b.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
