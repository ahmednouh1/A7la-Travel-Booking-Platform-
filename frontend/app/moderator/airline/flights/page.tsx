import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { apiServer } from '@/lib/api.server';
import { requireAirlineId } from '@/lib/airline-mod.server';
import { getAirports } from '@/lib/flights.server';
import { dateAt, timeAt, type Flight } from '@/lib/flights';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { Pagination } from '@/components/Pagination';
import { StatusBadge } from '@/components/flights/StatusBadge';
import { NoAirline } from '../NoAirline';
import { CancelFlightButton } from './CancelFlightButton';

export const metadata: Metadata = { title: 'My flights' };

type Props = { searchParams: Promise<{ page?: string; status?: string }> };
const STATUSES = ['', 'SCHEDULED', 'DELAYED', 'CANCELLED'];

// FLT-03 / FLT-05 / FLT-06: all flights of the moderator's airline. Dynamic SSR.
export default function AirlineFlightsPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<Loading label="Loading flights..." />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: Props) {
  const airlineId = await requireAirlineId();
  if (!airlineId) return <NoAirline />;
  const query = await searchParams;
  const page = Math.max(1, Number(query.page) || 1);
  const status = STATUSES.includes(query.status ?? '') ? (query.status ?? '') : '';

  let data: { items: Flight[]; total: number; pages: number };
  let airports;
  try {
    [data, airports] = await Promise.all([
      apiServer<{ items: Flight[]; total: number; pages: number }>(`/airlines/${airlineId}/flights?page=${page}&limit=10${status ? `&status=${status}` : ''}`),
      getAirports(),
    ]);
  } catch {
    return <ErrorState message="Could not load your flights." />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">Flights ({data.total})</h1>
        <Link href="/moderator/airline/flights/new" className="rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
          + New flight
        </Link>
      </div>
      <nav aria-label="Filter by status" className="flex flex-wrap gap-2 text-sm">
        {STATUSES.map((s) => (
          <Link
            key={s || 'all'}
            href={`/moderator/airline/flights${s ? `?status=${s}` : ''}`}
            className={`rounded-md border px-3 py-1 ${s === status ? 'border-blue-600 bg-blue-600 text-white' : 'hover:bg-gray-50 dark:hover:bg-gray-800'}`}
          >
            {s ? s.charAt(0) + s.slice(1).toLowerCase() : 'All'}
          </Link>
        ))}
      </nav>

      {data.items.length === 0 ? (
        <EmptyState
          title="No flights yet"
          hint="Create your first flight with its cabins and prices."
          action={<Link href="/moderator/airline/flights/new" className="text-sm text-blue-600 hover:underline">Create a flight</Link>}
        />
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600 dark:bg-gray-900">
              <tr>
                <th className="p-3">Flight</th>
                <th className="p-3">Route</th>
                <th className="p-3">Departure (local)</th>
                <th className="p-3">Seats left</th>
                <th className="p-3">Status</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((f) => {
                const tz = airports.get(f.departureAirportCode)?.timeZone;
                const left = f.cabins.reduce((s, c) => s + c.availableSeats, 0);
                const total = f.cabins.reduce((s, c) => s + c.totalSeats, 0);
                return (
                  <tr key={f._id} className="border-t">
                    <td className="p-3 font-medium">{f.flightNumber}</td>
                    <td className="p-3">
                      {f.departureAirportCode} &rarr; {f.arrivalAirportCode}
                    </td>
                    <td className="p-3">
                      {dateAt(f.departureAt, tz)} {timeAt(f.departureAt, tz)}
                    </td>
                    <td className="p-3">
                      {left} / {total}
                    </td>
                    <td className="p-3">
                      <StatusBadge status={f.status} />
                    </td>
                    <td className="space-x-3 p-3 whitespace-nowrap">
                      <Link href={`/moderator/airline/flights/${f._id}`} className="text-blue-600 hover:underline">
                        Manage
                      </Link>
                      {f.status !== 'CANCELLED' && <CancelFlightButton flightId={f._id} flightNumber={f.flightNumber} />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={page} totalPages={data.pages} basePath="/moderator/airline/flights" query={{ status: status || undefined }} />
    </div>
  );
}
