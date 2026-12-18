'use client';

import { useState } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { inputClass } from '@/components/FormField';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import type { Day } from '@/lib/itinerary-types';

type RoomResult = {
  _id: string;
  roomType: string;
  capacity: number;
  pricePerNight: number;
  totalPrice: number;
};

type HotelResult = {
  _id: string;
  name: string;
  city: string;
  address: string;
  description: string;
  cheapestRoomPrice: number;
  availableRooms: RoomResult[];
};

type HotelSearchResponse = {
  totalHotels: number;
  hotels: HotelResult[];
};

const buttonClass = 'rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm text-white disabled:opacity-50';
const message = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Could not search hotels. Please try again.';

export function HotelSearch({
  itineraryId,
  days,
  startDate,
}: {
  itineraryId: string;
  days: Day[];
  startDate: string;
}) {
  const [results, setResults] = useState<HotelSearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const firstDay = days[0];
  const lastDay = days[days.length - 1];
  const defaultCheckIn = (firstDay?.date ?? startDate).slice(0, 10);
  const defaultCheckOut = addOneDay((lastDay?.date ?? startDate).slice(0, 10));

  async function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const query = new URLSearchParams({
      destination: String(form.get('destination') ?? '').trim(),
      checkIn: String(form.get('checkIn') ?? ''),
      checkOut: String(form.get('checkOut') ?? ''),
      guests: String(form.get('guests') ?? '1'),
    });

    setLoading(true);
    setError(null);
    setResults(null);
    try {
      setResults(await apiClient<HotelSearchResponse>(`/itineraries/${itineraryId}/hotels?${query}`));
    } catch (requestError) {
      setError(message(requestError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div>
        <h3 className="font-semibold">Find hotels</h3>
        <p className="text-sm text-gray-600">Search availability for one of your itinerary stops.</p>
      </div>
      <form onSubmit={search} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <select name="destination" required defaultValue={firstDay?.city ?? ''} aria-label="Destination city" className={inputClass}>
          <option value="" disabled>Select an itinerary city</option>
          {days.map((day) => (
            <option key={day._id} value={day.city}>{day.city} · Day {day.dayNumber}</option>
          ))}
        </select>
        <input name="checkIn" type="date" required defaultValue={defaultCheckIn} aria-label="Hotel check-in date" className={inputClass} />
        <input name="checkOut" type="date" required defaultValue={defaultCheckOut} aria-label="Hotel check-out date" className={inputClass} />
        <input name="guests" type="number" min="1" max="20" required defaultValue="1" aria-label="Number of guests" className={inputClass} />
        <button type="submit" disabled={loading || days.length === 0} className={`${buttonClass} sm:col-span-2 lg:col-span-4`}>
          {loading ? 'Searching hotels...' : 'Search hotels'}
        </button>
      </form>

      {days.length === 0 && <p className="text-sm text-gray-500">Add itinerary days to choose a city for hotel search.</p>}
      {loading && <p role="status" className="text-sm text-gray-500">Loading hotel results...</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {results && results.hotels.length === 0 && (
        <EmptyState title="No available hotels found" hint="Try different dates or another itinerary city." />
      )}
      {results && results.hotels.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-gray-600">{results.totalHotels} hotel{results.totalHotels === 1 ? '' : 's'} found.</p>
          <ul className="space-y-3">
            {results.hotels.map((hotel) => <HotelCard key={hotel._id} hotel={hotel} />)}
          </ul>
        </div>
      )}
    </section>
  );
}

function HotelCard({ hotel }: { hotel: HotelResult }) {
  return (
    <li className="space-y-2 rounded-md bg-gray-50 p-3">
      <h4 className="font-medium">{hotel.name}</h4>
      <p className="text-sm text-gray-600">{hotel.city} · {hotel.address}</p>
      <p className="text-sm">{hotel.description}</p>
      <p className="text-sm font-medium">Rooms from {hotel.cheapestRoomPrice} per night</p>
      <ul className="space-y-1">
        {hotel.availableRooms.map((room) => (
          <li key={room._id} className="text-sm text-gray-600">
            {room.roomType} · up to {room.capacity} guests · {room.pricePerNight} per night · stay total {room.totalPrice}
          </li>
        ))}
      </ul>
    </li>
  );
}

function addOneDay(date: string) {
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}
