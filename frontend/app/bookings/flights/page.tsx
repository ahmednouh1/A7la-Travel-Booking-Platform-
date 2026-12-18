import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { apiServer } from "@/lib/api.server";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { PageHeader } from "@/components/PageHeader";
import { StatusPill } from "@/components/StatusPill";

export const metadata: Metadata = { title: "My flight bookings" };

type Booking = {
  _id: string;
  bookingReference: string;
  status: string;
  cabin: string;
  passengerCount: number;
  agreedPrice: number;
  createdAt?: string;
  flightId?: {
    _id: string;
    flightNumber: string;
    departureAirportCode: string;
    arrivalAirportCode: string;
    departureAt: string;
  };
};
const day = (value?: string) =>
  value
    ? new Intl.DateTimeFormat(undefined, {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date(value))
    : "Flight details unavailable";
const time = (value?: string) =>
  value
    ? new Intl.DateTimeFormat(undefined, { timeStyle: "short" }).format(
        new Date(value),
      )
    : "";
const money = (value: number) =>
  new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "EGP",
  }).format(value);

function PlaneIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="currentColor"
      aria-hidden="true"
    >
      <path
        d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"
        transform="rotate(90 12 12)"
      />
    </svg>
  );
}

export default async function FlightBookingsPage() {
  await requireUser(["USER"]);
  let bookings: Booking[];
  try {
    bookings = await apiServer<Booking[]>("/flight-bookings");
  } catch (error) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 py-4">
        <PageHeader eyebrow="Your trips" title="My flight bookings" />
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
  return (
    <div className="mx-auto max-w-4xl space-y-6 py-4">
      <PageHeader
        eyebrow="Your trips"
        title="My flight bookings"
        description="Open a booking to pay, pick seats, download the e-ticket, change or cancel it."
        action={
          <Link
            href="/flights/search"
            className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            Book a new flight
          </Link>
        }
      />
      {bookings.length === 0 ? (
        <EmptyState
          title="No flight bookings yet"
          hint="Your held and completed bookings will appear here."
          action={
            <Link
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
              href="/flights/search"
            >
              Find a flight
            </Link>
          }
        />
      ) : (
        <ul className="space-y-4">
          {bookings.map((booking) => (
            <li key={booking._id}>
              <Link
                href={"/bookings/flights/" + booking._id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-lg sm:flex-row"
              >
                <div className="flex-1 p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                      {booking.flightId?.flightNumber ?? "Flight"} ·{" "}
                      {booking.cabin.replaceAll("_", " ")}
                    </p>
                    <StatusPill status={booking.status} />
                  </div>
                  <div className="mt-4 flex items-center gap-4">
                    <div>
                      <p className="text-3xl font-extrabold tracking-tight">
                        {booking.flightId?.departureAirportCode ?? "—"}
                      </p>
                      <p className="text-xs text-gray-500">
                        {time(booking.flightId?.departureAt)}
                      </p>
                    </div>
                    <div className="relative flex flex-1 items-center text-blue-600">
                      <span className="h-px flex-1 border-t-2 border-dashed border-gray-300" />
                      <span className="mx-2 rounded-full bg-blue-50 p-1.5 ring-1 ring-blue-100">
                        <PlaneIcon />
                      </span>
                      <span className="h-px flex-1 border-t-2 border-dashed border-gray-300" />
                    </div>
                    <p className="text-3xl font-extrabold tracking-tight">
                      {booking.flightId?.arrivalAirportCode ?? "—"}
                    </p>
                  </div>
                  <p className="mt-3 text-sm text-gray-600">
                    {day(booking.flightId?.departureAt)}
                  </p>
                </div>
                <div className="relative flex items-center justify-between gap-4 border-t border-dashed border-gray-300 bg-gray-50/80 p-5 sm:w-56 sm:flex-col sm:items-start sm:justify-center sm:border-l-2 sm:border-t-0 sm:p-6">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                      Reference
                    </p>
                    <p className="font-mono text-sm font-bold text-gray-900">
                      {booking.bookingReference}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                      {booking.passengerCount} passenger
                      {booking.passengerCount === 1 ? "" : "s"}
                    </p>
                    <p className="text-lg font-bold text-gray-900">
                      {money(booking.agreedPrice)}
                    </p>
                  </div>
                  <span className="hidden text-sm font-semibold text-blue-700 sm:inline">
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
