import type { Metadata } from 'next';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Pagination } from '@/components/Pagination';
import type { AdminBookingItem, PaginatedAdminBookings } from '@/lib/admin-booking-types';

export const metadata: Metadata = { title: 'Bookings' };

const PAGE_SIZE = 20;

type SearchParams = Promise<{ page?: string }>;

const dateTime = (value: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const money = (value?: number) =>
  typeof value === 'number' ? new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EGP' }).format(value) : '-';

function details(b: AdminBookingItem) {
  if (b.bookingType === 'FLIGHT') {
    const parts = [
      b.cabin?.replaceAll('_', ' '),
      typeof b.passengerCount === 'number' ? `${b.passengerCount} passenger${b.passengerCount === 1 ? '' : 's'}` : undefined,
    ].filter(Boolean);
    return parts.length ? parts.join(' · ') : '-';
  }
  return '-';
}

export default async function AdminBookingsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireUser(['ADMIN']);
  const params = await searchParams;

  const requested = Number.parseInt(params.page ?? '1', 10);
  const pageParam = Number.isNaN(requested) || requested < 1 ? 1 : requested;

  let data: PaginatedAdminBookings;
  try {
    data = await apiServer<PaginatedAdminBookings>(`/admin/bookings?page=${pageParam}&limit=${PAGE_SIZE}`);
  } catch (error) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-bold tracking-tight">Bookings</h1>
        <ErrorState message={error instanceof Error ? error.message : 'Bookings could not be loaded.'} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-600">ADMIN</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Bookings</h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{data.total} flight and hotel bookings, newest first</p>
      </header>

      {data.items.length === 0 ? (
        <EmptyState title="No bookings yet" hint="Flight and hotel bookings will appear here." />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-white text-gray-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-gray-50 text-xs uppercase tracking-wide text-gray-600">
              <tr>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Details</th>
                <th className="px-4 py-3">Amount</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((b) => (
                <tr key={`${b.bookingType}-${b._id}`} className="border-b align-top last:border-0">
                  <td className="whitespace-nowrap px-4 py-3">{dateTime(b.createdAt)}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-800">{b.bookingType}</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs" title={b._id}>
                    {b.bookingReference ?? b._id.slice(-8)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs" title={b.userId}>
                    {b.userId.slice(-8)}
                  </td>
                  <td className="px-4 py-3">
                    {(b.status ?? b.bookingStatus)?.replaceAll('_', ' ') ?? '-'}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{details(b)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{money(b.agreedPrice ?? b.totalPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={data.page} totalPages={data.pages} basePath="/admin/bookings" />
    </div>
  );
}