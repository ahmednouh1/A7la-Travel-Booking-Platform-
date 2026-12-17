'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { money, primaryBtn, shortDate, type AvailableRoom, type HotelBooking } from '@/lib/hotels';
import { ErrorState } from '@/components/ErrorState';

type Props = { hotelId: string; rooms: AvailableRoom[]; checkIn: string; checkOut: string; guests: number; nights: number };

export function BookingForm({ hotelId, rooms, checkIn, checkOut, guests, nights }: Props) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const total = useMemo(
    () => rooms.filter((r) => selected.includes(r._id)).reduce((sum, r) => sum + r.totalPrice, 0),
    [rooms, selected],
  );

  const toggle = (id: string) => setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  async function submit() {
    if (selected.length === 0) return setError('Select at least one room.');
    setError(null);
    setSubmitting(true);
    try {
      // All selected rooms are reserved in ONE backend transaction.
      const { booking } = await apiClient<{ message: string; booking: HotelBooking }>('/hotel-bookings', {
        method: 'POST',
        body: { hotelId, roomIds: selected, checkIn, checkOut, guests },
      });
      // Same flow as flights: review and accept the policies, then pay.
      router.push(`/checkout?type=hotel&bookingId=${encodeURIComponent(booking._id)}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not create the booking. Please try again.');
      if (e instanceof ApiError && e.status === 409) {
        setSelected([]);
        router.refresh(); // someone else took a room: reload the list
      }
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-7 text-gray-900 dark:text-gray-100">
      <p className="rounded-xl border border-gray-200 bg-white p-5 text-base leading-7 text-gray-900">
        {shortDate(checkIn)} → {shortDate(checkOut)} · {nights} night{nights === 1 ? '' : 's'} · {guests} guest{guests === 1 ? '' : 's'}
      </p>
      {error && <ErrorState message={error} />}
      <fieldset className="space-y-4" disabled={submitting}>
        <legend className="mb-2 text-lg font-semibold text-gray-900 dark:text-gray-100">Choose one or more rooms</legend>
        {rooms.map((room) => {
          const checked = selected.includes(room._id);
          return (
            <label key={room._id} className={`flex cursor-pointer items-start gap-4 rounded-2xl border bg-white p-5 text-gray-900 shadow-sm transition sm:p-6 ${checked ? 'border-blue-600 ring-2 ring-blue-600' : 'border-gray-300 hover:border-blue-400'}`}>
              <input type="checkbox" checked={checked} onChange={() => toggle(room._id)} className="mt-1 h-5 w-5 shrink-0 accent-blue-700" />
              <span className="flex-1">
                <span className="block text-lg font-semibold text-gray-900">{room.roomType} <span className="text-base font-medium text-gray-700">· Room {room.roomNumber}</span></span>
                <span className="mt-1 block text-base leading-7 text-gray-800">Sleeps {room.capacity}{room.amenities.length > 0 && ` · ${room.amenities.join(', ')}`}</span>
              </span>
              <span className="text-right text-xl font-bold text-gray-900">{money(room.totalPrice)}</span>
            </label>
          );
        })}
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-gray-300 pt-6 dark:border-gray-500">
        <p className="text-xl text-gray-900 dark:text-gray-100">Total: <strong className="text-2xl">{money(total)}</strong> <span className="text-base text-gray-700 dark:text-gray-300">({selected.length} room{selected.length === 1 ? '' : 's'})</span></p>
        <button type="button" onClick={submit} disabled={submitting || selected.length === 0} className={primaryBtn}>
          {submitting ? 'Reserving...' : 'Reserve selected rooms'}
        </button>
      </div>
      <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-base leading-7 text-amber-950">The selected rooms are held for you for 10 minutes. Next you review the hotel policies and pay with a Stripe test card.</p>
    </div>
  );
}
