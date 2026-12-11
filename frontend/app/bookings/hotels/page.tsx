import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { BOOKING_STATUS_LABELS, money, nightsBetween, PAYMENT_STATUS_LABELS, PAYMENT_STATUS_STYLES, shortDate, STATUS_STYLES, type Hotel, type HotelBooking } from '@/lib/hotels';
import { HotelEmptyState } from '@/components/HotelEmptyState';
import { ErrorState } from '@/components/ErrorState';

export const metadata: Metadata = { title: 'My hotel bookings' };

export default async function HotelBookingsPage() {
  await requireUser(['USER']);
  let bookings: HotelBooking[];
  try {
    bookings = (await apiServer<{ bookings: HotelBooking[] }>('/hotel-bookings')).bookings;
  } catch (error) {
    return (
      <div className="mx-auto w-full min-w-0 max-w-[calc(100vw_-_4rem)] lg:max-w-5xl space-y-5 px-4 py-10 text-gray-900 dark:text-gray-100 sm:px-6">
        <h1 className="text-3xl font-bold">My hotel bookings</h1>
        <ErrorState message={error instanceof Error ? error.message : 'Bookings could not be loaded.'} />
      </div>
    );
  }

  // Bookings only store the hotel id, so look up each hotel name once.
  const ids = [...new Set(bookings.map((b) => String(b.hotelId)))];
  const names = new Map<string, string>();
  (await Promise.allSettled(ids.map((id) => apiServer<Hotel>(`/hotels/${id}`)))).forEach((r, i) => {
    if (r.status === 'fulfilled') names.set(ids[i], r.value.name);
  });

  return (
    <div className="mx-auto w-full min-w-0 max-w-[calc(100vw_-_4rem)] lg:max-w-5xl space-y-8 px-4 py-10 text-gray-900 dark:text-gray-100 sm:px-6">
      <header>
        <p className="text-base font-semibold tracking-wide text-blue-700 dark:text-blue-300">YOUR TRIPS</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">My hotel bookings</h1>
      </header>
      {bookings.length === 0 ? (
        <HotelEmptyState title="No hotel bookings yet" hint="Your reservations will appear here."
          action={<Link className="inline-flex min-h-12 items-center justify-center rounded-lg bg-blue-700 px-5 py-3 text-base font-semibold text-white hover:bg-blue-800" href="/hotels/search">Find a hotel</Link>} />
      ) : (
        <div className="space-y-5">
          {bookings.map((b) => (
            <Link key={b._id} href={`/bookings/hotels/${b._id}`} className="block rounded-2xl border border-gray-200 bg-white p-6 text-gray-900 shadow-sm transition hover:border-blue-400 hover:shadow-md sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-5">
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">{names.get(String(b.hotelId)) ?? 'Hotel'}</h2>
                  <p className="mt-2 text-base leading-7 text-gray-800">
                    {shortDate(b.checkIn)} → {shortDate(b.checkOut)} · {nightsBetween(b.checkIn, b.checkOut)} nights · {b.rooms.length} room{b.rooms.length === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2" aria-label="Booking and payment status">
                  <span className={`rounded-full px-4 py-2 text-base font-bold ${STATUS_STYLES[b.bookingStatus] ?? 'border border-gray-300 bg-gray-100 text-gray-900'}`}>Booking: {BOOKING_STATUS_LABELS[b.bookingStatus]}</span>
                  <span className={`rounded-full px-4 py-2 text-base font-bold ${PAYMENT_STATUS_STYLES[b.paymentStatus]}`}>{PAYMENT_STATUS_LABELS[b.paymentStatus]}</span>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap items-end justify-between gap-3 border-t border-gray-200 pt-4">
                <span className="text-base font-semibold uppercase tracking-wide text-gray-700">Total amount</span>
                <span className="text-2xl font-bold text-gray-900">{money(b.totalPrice)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
