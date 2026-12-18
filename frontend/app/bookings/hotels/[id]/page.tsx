import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { ApiError } from '@/lib/api-error';
import { apiServer } from '@/lib/api.server';
import { BOOKING_STATUS_LABELS, money, nightsBetween, PAYMENT_STATUS_LABELS, PAYMENT_STATUS_STYLES, paymentStatusMessage, shortDate, STATUS_STYLES, type Hotel, type HotelBooking, type HotelPolicy } from '@/lib/hotels';
import { ErrorState } from '@/components/ErrorState';
import { CancelHotelBooking } from './CancelHotelBooking';

export const metadata: Metadata = { title: 'Hotel booking' };

// Module-level so the page component itself stays pure (no Date.now while rendering).
function holdIsActive(holdExpiresAt?: string | null) {
  return !!holdExpiresAt && new Date(holdExpiresAt).getTime() > Date.now();
}

export default async function HotelBookingPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser(['USER']);
  const { id } = await params;

  let booking: HotelBooking;
  try {
    booking = await apiServer<HotelBooking>(`/hotel-bookings/${id}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    return <div className="mx-auto max-w-3xl py-8"><ErrorState message={error instanceof Error ? error.message : 'Booking could not be loaded.'} /></div>;
  }

  const [hotel, policy] = await Promise.all([
    apiServer<Hotel>(`/hotels/${booking.hotelId}`).catch(() => null),
    apiServer<HotelPolicy>(`/hotels/${booking.hotelId}/policies`).catch(() => null),
  ]);
  const nights = nightsBetween(booking.checkIn, booking.checkOut);
  const pending = booking.bookingStatus === 'PENDING_PAYMENT';

  return (
    <div className="mx-auto w-full min-w-0 max-w-[calc(100vw_-_4rem)] lg:max-w-4xl space-y-8 px-4 py-10 text-gray-900 dark:text-gray-100 sm:px-6">
      <header className="space-y-2">
        <Link href="/bookings/hotels" className="text-base font-medium text-blue-700 hover:text-blue-900 hover:underline dark:text-blue-300 dark:hover:text-blue-200">← My hotel bookings</Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-4xl font-bold tracking-tight">{hotel?.name ?? 'Hotel booking'}</h1>
          <span className={`rounded-full px-5 py-3 text-base font-bold ${STATUS_STYLES[booking.bookingStatus] ?? 'border border-gray-300 bg-gray-100 text-gray-900'}`}>
            Booking: {BOOKING_STATUS_LABELS[booking.bookingStatus]}
          </span>
        </div>
        {hotel && <p className="text-lg text-gray-700 dark:text-gray-300">{hotel.city} · {hotel.address}</p>}
      </header>

      <section aria-label="Payment status" className="space-y-4">
        <span className={`inline-flex rounded-full px-5 py-3 text-base font-bold ${PAYMENT_STATUS_STYLES[booking.paymentStatus]}`}>
          {PAYMENT_STATUS_LABELS[booking.paymentStatus]}
        </span>
        <div role="status" className={`rounded-2xl border p-5 text-base leading-7 ${booking.paymentStatus === 'PAID' ? 'border-green-300 bg-green-50 text-green-950' : booking.paymentStatus === 'FAILED' ? 'border-red-300 bg-red-50 text-red-950' : booking.paymentStatus === 'REFUNDED' ? 'border-violet-300 bg-violet-50 text-violet-950' : 'border-amber-300 bg-amber-50 text-amber-950'}`}>
          <p className="font-semibold">{paymentStatusMessage(booking)}</p>
          {pending && booking.paymentStatus === 'PENDING' && booking.holdExpiresAt && <p className="mt-1">Room hold expires {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(booking.holdExpiresAt))}.</p>}
        </div>
        {pending && holdIsActive(booking.holdExpiresAt) && (
          <Link
            href={`/checkout?type=hotel&bookingId=${encodeURIComponent(booking._id)}`}
            className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 shadow-sm px-6 py-3 text-base font-semibold text-white hover:bg-blue-800"
          >
            {booking.paymentStatus === 'FAILED' ? 'Try payment again' : 'Pay now'}
          </Link>
        )}
      </section>

      <section className="grid gap-5 rounded-2xl border border-gray-200 bg-white p-6 text-base text-gray-900 shadow-sm sm:grid-cols-2 sm:p-7 lg:grid-cols-3">
        <div><p className="font-semibold text-gray-700">Check-in</p><p className="mt-1 font-medium text-gray-900">{shortDate(booking.checkIn)}{policy && ` · from ${policy.checkInTime}`}</p></div>
        <div><p className="font-semibold text-gray-700">Check-out</p><p className="mt-1 font-medium text-gray-900">{shortDate(booking.checkOut)}{policy && ` · until ${policy.checkOutTime}`}</p></div>
        <div><p className="font-semibold text-gray-700">Guests and stay</p><p className="mt-1 font-medium text-gray-900">{booking.guests} · {nights} night{nights === 1 ? '' : 's'}</p></div>
        <div className="sm:col-span-2 lg:col-span-3"><p className="font-semibold text-gray-700">Booking ID</p><p className="mt-1 break-all font-mono text-sm text-gray-900">{booking._id}</p></div>
      </section>

      <section className="rounded-2xl border border-blue-300 bg-blue-950 p-6 text-white shadow-sm sm:p-7">
        <p className="text-sm font-semibold uppercase tracking-wide text-blue-100">Total amount</p>
        <p className="mt-1 text-4xl font-bold">{money(booking.totalPrice)}</p>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-bold">Rooms</h2>
        <ul className="divide-y divide-gray-200 overflow-hidden rounded-2xl border border-gray-200 bg-white text-gray-900 shadow-sm">
          {booking.rooms.map((room) => (
            <li key={room.roomId} className="flex flex-wrap items-center justify-between gap-3 p-5 text-base sm:p-6">
              <span className="font-semibold text-gray-900">Room {room.roomNumber}</span>
              <span className="text-lg font-bold text-gray-900">{money(room.totalPrice)}</span>
            </li>
          ))}
        </ul>
      </section>

      {policy && (
        <section className="space-y-3 text-base leading-7 text-gray-900 dark:text-gray-100">
          <h2 className="text-2xl font-bold">Cancellation policy</h2>
          <p>{policy.cancellationPolicy}</p>
          <p className="text-gray-700 dark:text-gray-300">{policy.refundPolicy}</p>
        </section>
      )}

      {booking.bookingStatus === 'CANCELLED' && (
        <p className="rounded-xl border border-gray-300 bg-gray-100 p-5 text-base leading-7 text-gray-900">
          Cancelled{booking.cancelledAt && ` on ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(booking.cancelledAt))}`}.
          {booking.cancellationReason && ` Reason: ${booking.cancellationReason}`}
          {!!booking.refundAmount && ` Refund: ${money(booking.refundAmount)} (${booking.refundPercent}%) to your card.`}
        </p>
      )}

      {(pending || booking.bookingStatus === 'CONFIRMED') && (
        <div className="space-y-4">
          <CancelHotelBooking
            bookingId={booking._id}
            confirmed={booking.bookingStatus === 'CONFIRMED'}
            totalPrice={booking.totalPrice}
            checkIn={booking.checkIn}
          />
        </div>
      )}
    </div>
  );
}
