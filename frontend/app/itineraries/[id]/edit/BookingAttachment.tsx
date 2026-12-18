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
type FlightDetails = {
  flightNumber: string;
  departureAirportCode: string;
  arrivalAirportCode: string;
  departureAt: string;
};
type FlightBooking = {
  _id: string;
  status: string;
  bookingReference: string;
  passengerCount: number;
  agreedPrice: number;
  flightId: FlightDetails | string | null;
};
type BookingType = AttachedBooking['bookingType'];

const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
const date = (value: string) => new Date(value).toLocaleDateString();
const bookingKey = (type: BookingType, id: string) => `${type}:${id}`;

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
  const [hotelBookings, setHotelBookings] = useState<HotelBooking[]>([]);
  const [flightBookings, setFlightBookings] = useState<FlightBooking[]>([]);
  const [attached, setAttached] = useState(attachedBookings);
  const [loading, setLoading] = useState(true);
  const [busyBooking, setBusyBooking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedDays, setSelectedDays] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    void Promise.all([
      apiClient<HotelBookingsResponse>('/hotel-bookings'),
      apiClient<FlightBooking[]>('/flight-bookings'),
    ])
      .then(([hotels, flights]) => {
        if (!active) return;
        setHotelBookings(hotels.bookings.filter((booking) => booking.bookingStatus === 'CONFIRMED'));
        setFlightBookings(flights.filter((booking) => booking.status === 'CONFIRMED'));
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

  async function attach(bookingType: BookingType, bookingId: string, dayId: string) {
    if (!dayId) {
      setError('Choose an itinerary day for this booking.');
      return;
    }
    const key = bookingKey(bookingType, bookingId);
    setBusyBooking(key);
    setError(null);
    try {
      const result = await apiClient<AttachedBooking[]>(`/itineraries/${itineraryId}/bookings`, {
        method: 'POST',
        body: { bookingType, bookingId, dayId },
      });
      setAttached(result);
      router.refresh();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusyBooking(null);
    }
  }

  const attachedHotelIds = new Set(attached.filter((booking) => booking.bookingType === 'hotel').map((booking) => booking.bookingId));
  const attachedFlightIds = new Set(attached.filter((booking) => booking.bookingType === 'flight').map((booking) => booking.bookingId));
  const availableHotelBookings = hotelBookings.filter((booking) => !attachedHotelIds.has(booking._id));
  const availableFlightBookings = flightBookings.filter((booking) => !attachedFlightIds.has(booking._id));
  const attachedForDays = attached.filter((booking) => booking.dayId);
  const attachedWithoutDay = attached.filter((booking) => !booking.dayId);
  const hasAvailableBookings = availableHotelBookings.length + availableFlightBookings.length > 0;
  const hasConfirmedBookings = hotelBookings.length + flightBookings.length > 0;

  return (
    <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div>
        <h2 className="font-semibold">Attach a confirmed booking</h2>
        <p className="text-sm text-gray-600">
          Attach your confirmed flight or hotel bookings to the itinerary day they belong to.
        </p>
      </div>

      {loading && <p role="status" className="text-sm text-gray-500">Loading your confirmed bookings...</p>}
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
                      if (item.bookingType === 'hotel') {
                        const booking = hotelBookings.find((candidate) => candidate._id === item.bookingId);
                        return (
                          <li key={bookingKey(item.bookingType, item.bookingId)}>
                            Hotel booking · {booking ? `${date(booking.checkIn)} – ${date(booking.checkOut)}` : item.bookingId}
                          </li>
                        );
                      }

                      const booking = flightBookings.find((candidate) => candidate._id === item.bookingId);
                      const flight = booking && typeof booking.flightId === 'object' ? booking.flightId : null;
                      return (
                        <li key={bookingKey(item.bookingType, item.bookingId)}>
                          {flight
                            ? `Flight ${flight.flightNumber} · ${flight.departureAirportCode} → ${flight.arrivalAirportCode} · ${date(flight.departureAt)}`
                            : `Flight booking · ${booking?.bookingReference ?? item.bookingId}`}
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
          {attachedWithoutDay.length} attached booking{attachedWithoutDay.length === 1 ? ' has' : 's have'} no day assigned.
        </p>
      )}
      {!loading && !error && !hasConfirmedBookings && (
        <EmptyState title="No confirmed bookings" hint="Your confirmed flight and hotel bookings will appear here." />
      )}
      {!loading && !error && hasConfirmedBookings && !hasAvailableBookings && (
        <EmptyState title="All confirmed bookings are attached" />
      )}
      {availableHotelBookings.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium">Confirmed hotel bookings</h3>
          <ul className="space-y-2">
            {availableHotelBookings.map((booking) => {
              const key = bookingKey('hotel', booking._id);
              return (
                <li key={booking._id} className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-gray-50 p-3">
                  <div className="text-sm">
                    <p className="font-medium">Hotel stay · {booking.guests} guest{booking.guests === 1 ? '' : 's'}</p>
                    <p className="text-gray-600">
                      {date(booking.checkIn)} – {date(booking.checkOut)} · {booking.totalPrice}
                    </p>
                  </div>
                  <select
                    aria-label={`Day for hotel booking ${booking._id}`}
                    value={selectedDays[key] ?? days[0]?._id ?? ''}
                    onChange={(event) => setSelectedDays((current) => ({ ...current, [key]: event.target.value }))}
                    disabled={days.length === 0 || busyBooking !== null}
                    className="rounded-md border px-3 py-2 text-sm"
                  >
                    <option value="" disabled>Select itinerary day</option>
                    {days.map((day) => (
                      <option key={day._id} value={day._id}>Day {day.dayNumber}: {day.city}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busyBooking !== null || days.length === 0}
                    onClick={() => void attach('hotel', booking._id, selectedDays[key] ?? days[0]?._id ?? '')}
                    className="rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm text-white disabled:opacity-50"
                  >
                    {busyBooking === key ? 'Attaching...' : 'Attach'}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {availableFlightBookings.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium">Confirmed flight bookings</h3>
          <ul className="space-y-2">
            {availableFlightBookings.map((booking) => {
              const key = bookingKey('flight', booking._id);
              const flight = typeof booking.flightId === 'object' ? booking.flightId : null;
              return (
                <li key={booking._id} className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-gray-50 p-3">
                  <div className="text-sm">
                    <p className="font-medium">
                      {flight
                        ? `Flight ${flight.flightNumber} · ${flight.departureAirportCode} → ${flight.arrivalAirportCode}`
                        : `Flight booking · ${booking.bookingReference}`}
                    </p>
                    <p className="text-gray-600">
                      {flight ? `${date(flight.departureAt)} · ` : ''}{booking.passengerCount} passenger{booking.passengerCount === 1 ? '' : 's'} · {booking.agreedPrice}
                    </p>
                  </div>
                  <select
                    aria-label={`Day for flight booking ${booking.bookingReference}`}
                    value={selectedDays[key] ?? days[0]?._id ?? ''}
                    onChange={(event) => setSelectedDays((current) => ({ ...current, [key]: event.target.value }))}
                    disabled={days.length === 0 || busyBooking !== null}
                    className="rounded-md border px-3 py-2 text-sm"
                  >
                    <option value="" disabled>Select itinerary day</option>
                    {days.map((day) => (
                      <option key={day._id} value={day._id}>Day {day.dayNumber}: {day.city}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busyBooking !== null || days.length === 0}
                    onClick={() => void attach('flight', booking._id, selectedDays[key] ?? days[0]?._id ?? '')}
                    className="rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm text-white disabled:opacity-50"
                  >
                    {busyBooking === key ? 'Attaching...' : 'Attach'}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
