import Link from 'next/link';
import { money, type SearchHotel } from '@/lib/hotels';

type Props = { hotel: SearchHotel; stay?: { checkIn: string; checkOut: string; guests: number } };

/** One hotel search result (server component). */
export function HotelCard({ hotel, stay }: Props) {
  const qs = stay ? `?${new URLSearchParams({ checkIn: stay.checkIn, checkOut: stay.checkOut, guests: String(stay.guests) })}` : '';
  const rooms = hotel.availableRooms?.length ?? 0;
  return (
    <article className="flex flex-col gap-5 rounded-2xl border border-gray-200 bg-white p-6 text-gray-900 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-lg sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-2">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">{hotel.name}</h2>
          <p className="text-base text-gray-800">{hotel.city} · {hotel.address}</p>
        </div>
        <p className="line-clamp-3 text-base leading-7 text-gray-900">{hotel.description}</p>
        {hotel.amenities.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {hotel.amenities.slice(0, 5).map((a) => (
              <li key={a} className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-900">{a}</li>
            ))}
            {hotel.amenities.length > 5 && <li className="text-sm text-gray-700">+{hotel.amenities.length - 5} more</li>}
          </ul>
        )}
      </div>
      <div className="flex shrink-0 items-center justify-between gap-4 sm:flex-col sm:items-end">
        <div className="sm:text-right">
          <p className="text-sm text-gray-700">from</p>
          <p className="text-2xl font-semibold text-gray-900">{money(hotel.cheapestRoomPrice)}</p>
          <p className="text-sm text-gray-700">per night · {rooms} room{rooms === 1 ? '' : 's'} available</p>
        </div>
        <Link href={`/hotels/${hotel._id}${qs}`} className="inline-flex min-h-12 items-center justify-center rounded-lg bg-blue-700 px-5 py-3 text-base font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">View hotel</Link>
      </div>
    </article>
  );
}
