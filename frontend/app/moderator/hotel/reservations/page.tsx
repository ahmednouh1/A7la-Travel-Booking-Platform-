import type { Metadata } from 'next';
import { apiServer } from '@/lib/api.server';
import { requireHotelMod, NO_HOTEL_MESSAGE } from '@/lib/moderator-hotel';
import { BOOKING_STATUS_LABELS, first, hotelFormInputCls, money, PAYMENT_STATUS_LABELS, PAYMENT_STATUS_STYLES, secondaryBtn, shortDate, STATUS_STYLES, type HotelBooking } from '@/lib/hotels';
import { HotelEmptyState } from '@/components/HotelEmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Pagination } from '@/components/Pagination';

export const metadata: Metadata = { title: 'Reservations' };
const PAGE_SIZE = 10;
const STATUSES = ['PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'FAILED', 'EXPIRED'] as const;

export default async function ReservationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { hotelId } = await requireHotelMod();
  if (!hotelId) return <ErrorState message={NO_HOTEL_MESSAGE} />;
  const sp = await searchParams;
  const status = STATUSES.includes(first(sp.status) as (typeof STATUSES)[number]) ? first(sp.status)! : '';

  let all: HotelBooking[];
  try { all = (await apiServer<{ reservations: HotelBooking[] }>(`/hotels/${hotelId}/reservations`)).reservations; }
  catch (error) { return <ErrorState message={error instanceof Error ? error.message : 'Reservations could not be loaded.'} />; }

  const filtered = status ? all.filter((r) => r.bookingStatus === status) : all;
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(Math.max(Number(first(sp.page)) || 1, 1), totalPages);
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <section className="space-y-6 text-gray-900 dark:text-gray-100">
      <form method="get" className="flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="status" className="mb-2 block text-base font-medium text-gray-900 dark:text-gray-100">Booking status</label>
          <select id="status" name="status" defaultValue={status} className={`${hotelFormInputCls} w-56`}>
            <option value="">All</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>)}
          </select>
        </div>
        <button type="submit" className={secondaryBtn}>Filter reservations</button>
        <p className="text-base text-gray-700 dark:text-gray-200 sm:ml-auto">{filtered.length} reservation{filtered.length === 1 ? '' : 's'}</p>
      </form>
      {rows.length === 0 ? (
        <HotelEmptyState title="No reservations" hint={status ? 'No reservations match this filter.' : 'Reservations will appear here when guests book your rooms.'} />
      ) : (
        <div className="space-y-4">
          {rows.map((r) => (
            <article key={r._id} className="space-y-5 rounded-xl border bg-white p-6 text-gray-900">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-200 pb-4">
                <div>
                  <p className="text-sm font-medium text-gray-600">Reservation</p>
                  <p className="mt-1 font-mono text-lg font-semibold">#{r._id.slice(-8).toUpperCase()}</p>
                </div>
                <p className="text-2xl font-bold">{money(r.totalPrice)}</p>
              </div>
              <dl className="grid gap-x-6 gap-y-4 text-base sm:grid-cols-2 lg:grid-cols-3">
                <div><dt className="text-sm font-medium text-gray-600">Stay</dt><dd className="mt-1 font-semibold">{shortDate(r.checkIn)} to {shortDate(r.checkOut)}</dd></div>
                <div><dt className="text-sm font-medium text-gray-600">Rooms</dt><dd className="mt-1 font-semibold">{r.rooms.map((x) => x.roomNumber).join(', ')}</dd></div>
                <div><dt className="text-sm font-medium text-gray-600">Guests</dt><dd className="mt-1 font-semibold">{r.guests}</dd></div>
                <div><dt className="text-sm font-medium text-gray-600">Booking status</dt><dd className="mt-2"><span className={`inline-flex rounded-full px-3 py-1 text-sm font-semibold ${STATUS_STYLES[r.bookingStatus] ?? 'bg-gray-100 text-gray-900'}`}>{BOOKING_STATUS_LABELS[r.bookingStatus]}</span></dd></div>
                <div><dt className="text-sm font-medium text-gray-600">Payment status</dt><dd className="mt-2"><span className={`inline-flex rounded-full px-3 py-1 text-sm font-semibold ${PAYMENT_STATUS_STYLES[r.paymentStatus]}`}>{PAYMENT_STATUS_LABELS[r.paymentStatus]}</span></dd></div>
              </dl>
            </article>
          ))}
        </div>
      )}
      <Pagination page={page} totalPages={totalPages} basePath="/moderator/hotel/reservations" query={{ status }} variant="dark" />
    </section>
  );
}
