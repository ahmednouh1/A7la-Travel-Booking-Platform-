'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { EmptyState } from '@/components/EmptyState';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import type { AttachedBooking, Day } from '@/lib/itinerary-types';

type HotelBooking = {
  _id: string;
  bookingStatus: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  totalPrice: number;
};

type HotelBookingsResponse = { totalBookings: number; bookings: HotelBooking[] };

const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
const date = (value: string) => new Date(value).toLocaleDateString();

export function BookingAttachment({
  itineraryId,
  days,
  attachedBookings = [],
}: {
  itineraryId: string;
  days: Day[];
  attachedBookings?: AttachedBooking[];
}) {
  const router = useRouter();
  const [bookings, setBookings] = useState<HotelBooking[]>([]);
  const [attached, setAttached] = useState(attachedBookings);
  const [loading, setLoading] = useState(true);
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedDays, setSelectedDays] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    void apiClient<HotelBookingsResponse>('/hotel-bookings')
      .then(({ bookings: mine }) => {
        if (active) setBookings(mine.filter((booking) => booking.bookingStatus === 'CONFIRMED'));
      })
      .catch((requestError: unknown) => {
        if (active) setError(errorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function attach(bookingId: string, dayId: string) {
    if (!dayId) {
      setError('Choose an itinerary day for this booking.');
      return;
    }
    setBusyBookingId(bookingId);
    setError(null);
    try {
      const result = await apiClient<AttachedBooking[]>(`/itineraries/${itineraryId}/bookings`, {
        method: 'POST',
        body: { bookingType: 'hotel', bookingId, dayId },
      });
      setAttached(result);
      router.refresh();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusyBookingId(null);
    }
  }

  const attachedHotelIds = new Set(
    attached.filter((booking) => booking.bookingType === 'hotel').map((booking) => booking.bookingId),
  );
  const availableBookings = bookings.filter((booking) => !attachedHotelIds.has(booking._id));
  const attachedForDays = attached.filter((booking) => booking.bookingType === 'hotel' && booking.dayId);
  const attachedWithoutDay = attached.filter((booking) => booking.bookingType === 'hotel' && !booking.dayId);

  return (
    <section className="space-y-4 rounded-md border p-4">
      <div>
        <h2 className="font-semibold">Attach a confirmed booking</h2>
        <p className="text-sm text-gray-600">
          Attach confirmed hotel bookings to the itinerary day they belong to.
        </p>
        <p className="text-sm text-gray-600">Flight booking attachments are not supported by the backend yet.</p>
      </div>

      {loading && <p role="status" className="text-sm text-gray-500">Loading your confirmed hotel bookings...</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {attachedForDays.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium">Bookings by itinerary day</h3>
          {days.map((day) => {
            const dayBookings = attachedForDays.filter((booking) => booking.dayId === day._id);
            return (
              <div key={day._id} className="rounded-md bg-gray-50 p-3">
                <h4 className="text-sm font-medium">Day {day.dayNumber}: {day.city}</h4>
                {dayBookings.length === 0 ? (
                  <p className="text-sm text-gray-500">No bookings attached.</p>
                ) : (
                  <ul className="mt-1 space-y-1 text-sm text-gray-600">
                    {dayBookings.map((item) => {
                      const booking = bookings.find((candidate) => candidate._id === item.bookingId);
                      return (
                        <li key={item.bookingId}>
                          Hotel booking · {booking ? `${date(booking.checkIn)} – ${date(booking.checkOut)}` : item.bookingId}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
      {attachedWithoutDay.length > 0 && (
        <p className="text-sm text-amber-700">
          {attachedWithoutDay.length} existing booking{attachedWithoutDay.length === 1 ? ' has' : 's have'} no day assigned.
        </p>
      )}
      {!loading && !error && bookings.length === 0 && (
        <EmptyState title="No confirmed hotel bookings" hint="Confirmed hotel bookings will appear here." />
      )}
      {!loading && !error && bookings.length > 0 && availableBookings.length === 0 && (
        <EmptyState title="All confirmed hotel bookings are attached" />
      )}
      {availableBookings.length > 0 && (
        <ul className="space-y-2">
          {availableBookings.map((booking) => (
            <li key={booking._id} className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-gray-50 p-3">
              <div className="text-sm">
                <p className="font-medium">Hotel stay · {booking.guests} guest{booking.guests === 1 ? '' : 's'}</p>
                <p className="text-gray-600">
                  {date(booking.checkIn)} – {date(booking.checkOut)} · {booking.totalPrice}
                </p>
              </div>
              <select
                aria-label={`Day for hotel booking ${booking._id}`}
                value={selectedDays[booking._id] ?? days[0]?._id ?? ''}
                onChange={(event) => setSelectedDays((current) => ({ ...current, [booking._id]: event.target.value }))}
                disabled={days.length === 0 || busyBookingId !== null}
                className="rounded-md border px-3 py-2 text-sm"
              >
                <option value="" disabled>Select itinerary day</option>
                {days.map((day) => (
                  <option key={day._id} value={day._id}>Day {day.dayNumber}: {day.city}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={busyBookingId !== null || days.length === 0}
                onClick={() => void attach(booking._id, selectedDays[booking._id] ?? days[0]?._id ?? '')}
                className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                {busyBookingId === booking._id ? 'Attaching...' : 'Attach'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
