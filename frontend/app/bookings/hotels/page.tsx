import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { apiServer } from "@/lib/api.server";
import {
  BOOKING_STATUS_LABELS,
  money,
  nightsBetween,
  PAYMENT_STATUS_LABELS,
  shortDate,
  type Hotel,
  type HotelBooking,
} from "@/lib/hotels";
import { HotelEmptyState } from "@/components/HotelEmptyState";
import { ErrorState } from "@/components/ErrorState";
import { PageHeader } from "@/components/PageHeader";
import { StatusPill } from "@/components/StatusPill";

export const metadata: Metadata = { title: "My hotel bookings" };

export default async function HotelBookingsPage() {
  await requireUser(["USER"]);
  let bookings: HotelBooking[];
  try {
    bookings = (
      await apiServer<{ bookings: HotelBooking[] }>("/hotel-bookings")
    ).bookings;
  } catch (error) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 py-4">
        <PageHeader eyebrow="Your trips" title="My hotel bookings" />
        <ErrorState
          message={
            error instanceof Error
              ? error.message
              : "Bookings could not be loaded."
          }
        />
      </div>
    );
  }

  // Bookings only store the hotel id, so look up each hotel name once.
  const ids = [...new Set(bookings.map((b) => String(b.hotelId)))];
  const names = new Map<string, string>();
  (
    await Promise.allSettled(ids.map((id) => apiServer<Hotel>(`/hotels/${id}`)))
  ).forEach((r, i) => {
    if (r.status === "fulfilled") names.set(ids[i], r.value.name);
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6 py-4">
      <PageHeader
        eyebrow="Your trips"
        title="My hotel bookings"
        description="Open a booking to pay, see the cancellation policy, cancel it or write a review after your stay."
        action={
          <Link
            href="/hotels/search"
            className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            Book a new stay
          </Link>
        }
      />
      {bookings.length === 0 ? (
        <HotelEmptyState
          title="No hotel bookings yet"
          hint="Your reservations will appear here."
          action={
            <Link
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              href="/hotels/search"
            >
              Find a hotel
            </Link>
          }
        />
      ) : (
        <ul className="space-y-4">
          {bookings.map((b) => (
            <li key={b._id}>
              <Link
                href={`/bookings/hotels/${b._id}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-lg sm:flex-row"
              >
                <div
                  className="hidden w-28 shrink-0 items-center justify-center bg-gradient-to-br from-amber-300 via-orange-400 to-rose-500 text-white sm:flex"
                  aria-hidden="true"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-9 w-9"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M3 21h18M6 21V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16M9 8h2M9 12h2M9 16h2M13 8h1M13 12h1M13 16h1" />
                  </svg>
                </div>
                <div className="flex-1 p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h2 className="text-xl font-bold text-gray-900">
                      {names.get(String(b.hotelId)) ?? "Hotel"}
                    </h2>
                    <div
                      className="flex flex-wrap gap-2"
                      aria-label="Booking and payment status"
                    >
                      <StatusPill
                        status={b.bookingStatus}
                        label={`Booking: ${BOOKING_STATUS_LABELS[b.bookingStatus]}`}
                      />
                      <StatusPill
                        status={b.paymentStatus}
                        label={PAYMENT_STATUS_LABELS[b.paymentStatus]}
                      />
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                        Check-in
                      </p>
                      <p className="font-semibold">{shortDate(b.checkIn)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                        Check-out
                      </p>
                      <p className="font-semibold">{shortDate(b.checkOut)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                        Stay
                      </p>
                      <p className="font-semibold">
                        {nightsBetween(b.checkIn, b.checkOut)} nights ·{" "}
                        {b.rooms.length} room{b.rooms.length === 1 ? "" : "s"}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4 border-t border-dashed border-gray-300 bg-gray-50/80 p-5 sm:w-52 sm:flex-col sm:items-start sm:justify-center sm:border-l-2 sm:border-t-0 sm:p-6">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                      Total amount
                    </p>
                    <p className="text-lg font-bold text-gray-900">
                      {money(b.totalPrice)}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-blue-700">
                    View booking{" "}
                    <span className="inline-block transition-transform group-hover:translate-x-1">
                      →
                    </span>
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
