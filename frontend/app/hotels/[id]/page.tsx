import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ApiError } from '@/lib/api-error';
import { apiPublicServer } from '@/lib/api.server';
import {
  money, nightsBetween, parseStay, shortDate, inputCls, primaryBtn, todayISO,
  type AvailableRoomsResponse, type Hotel, type HotelPolicy,
} from '@/lib/hotels';
import { HotelEmptyState } from '@/components/HotelEmptyState';
import { ErrorState } from '@/components/ErrorState';


type SP = Record<string, string | string[] | undefined>;

async function loadHotel(id: string): Promise<Hotel> {
  try {
    return await apiPublicServer<Hotel>(`/hotels/${id}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  try {
    const hotel = await apiPublicServer<Hotel>(`/hotels/${(await params).id}`);
    return { title: hotel.name, description: hotel.description.slice(0, 155) };
  } catch {
    return { title: 'Hotel' };
  }
}

export default async function HotelDetailsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const { id } = await params;
  const sp = await searchParams;
  const hotel = await loadHotel(id);
  const stay = parseStay(sp);

  const [policy, rooms] = await Promise.all([
    apiPublicServer<HotelPolicy>(`/hotels/${id}/policies`).catch(() => null), // 404 = moderator has not set policies yet
    stay.ready
      ? apiPublicServer<AvailableRoomsResponse>(
          `/hotels/${id}/rooms/available?${new URLSearchParams({ checkIn: stay.checkIn, checkOut: stay.checkOut, guests: String(stay.guests) })}`,
        ).catch((e: unknown) => (e instanceof Error ? e : new Error('Rooms could not be loaded.')))
      : Promise.resolve(null),
  ]);

  const bookable = hotel.status === 'ACTIVE';
  const nights = stay.ready ? nightsBetween(stay.checkIn, stay.checkOut) : 0;
  const bookQs = new URLSearchParams({ checkIn: stay.checkIn, checkOut: stay.checkOut, guests: String(stay.guests) });

  return (
    <div className="mx-auto w-full min-w-0 max-w-[calc(100vw_-_4rem)] lg:max-w-5xl space-y-10 px-4 py-10 text-gray-900 dark:text-gray-100 sm:px-6">
      <header className="space-y-2">
        <Link href="/hotels/search" className="text-base font-medium text-blue-700 hover:text-blue-900 hover:underline dark:text-blue-300 dark:hover:text-blue-200">← Back to search</Link>
        <h1 className="text-4xl font-bold tracking-tight">{hotel.name}</h1>
        <p className="text-lg text-gray-700 dark:text-gray-300">{hotel.city} · {hotel.address}</p>
        {!bookable && <ErrorState message="This hotel is currently not accepting new bookings." />}
      </header>

      <section className="space-y-4">
        <p className="whitespace-pre-line text-lg leading-8 text-gray-900 dark:text-gray-100">{hotel.description}</p>
        {hotel.amenities.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {hotel.amenities.map((a) => <li key={a} className="rounded-full border border-gray-300 bg-gray-100 px-4 py-2 text-base font-medium text-gray-900">{a}</li>)}
          </ul>
        )}
      </section>

      <section className="space-y-5">
        <h2 className="text-2xl font-bold">Available rooms</h2>
        <form method="get" className="flex flex-wrap items-end gap-5 rounded-2xl border border-gray-200 bg-white p-6 text-gray-900 sm:p-7">
          <div className="min-w-40 flex-1"><label className="mb-2 block text-base font-semibold text-gray-900" htmlFor="checkIn">Check-in</label>
            <input id="checkIn" name="checkIn" type="date" required min={todayISO()} defaultValue={stay.checkIn} className={inputCls} /></div>
          <div className="min-w-40 flex-1"><label className="mb-2 block text-base font-semibold text-gray-900" htmlFor="checkOut">Check-out</label>
            <input id="checkOut" name="checkOut" type="date" required min={stay.checkIn || todayISO()} defaultValue={stay.checkOut} className={inputCls} /></div>
          <div className="w-full sm:w-36"><label className="mb-2 block text-base font-semibold text-gray-900" htmlFor="guests">Guests</label>
            <input id="guests" name="guests" type="number" min={1} max={20} required defaultValue={stay.guests} className={inputCls} /></div>
          <button className={primaryBtn} type="submit">Check availability</button>
        </form>

        {stay.error && <ErrorState message={stay.error} />}
        {!stay.ready && !stay.error && <HotelEmptyState title="Pick your dates" hint="Choose check-in, check-out and guests to see which rooms are free." />}
        {rooms instanceof Error && <ErrorState message={rooms.message} />}
        {rooms && !(rooms instanceof Error) && (
          rooms.availableRooms.length === 0
            ? <HotelEmptyState title="No rooms available for these dates" hint="Try other dates or a smaller group." />
            : (
              <>
                <ul className="space-y-3">
                  {rooms.availableRooms.map((room) => (
                    <li key={room._id} className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-gray-200 bg-white p-5 text-gray-900 shadow-sm sm:p-6">
                      <div>
                        <p className="text-xl font-semibold text-gray-900">{room.roomType} <span className="text-base font-medium text-gray-700">· Room {room.roomNumber}</span></p>
                        <p className="mt-1 text-base text-gray-800">Sleeps {room.capacity}{room.amenities.length > 0 && ` · ${room.amenities.join(', ')}`}</p>
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="text-2xl font-bold text-gray-900">{money(room.totalPrice)}</p>
                        <p className="text-sm text-gray-700">{nights} night{nights === 1 ? '' : 's'} · {shortDate(stay.checkIn)} → {shortDate(stay.checkOut)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                {bookable && (
                  <Link href={`/hotels/${id}/book?${bookQs}`} className={`${primaryBtn} inline-block`}>Select rooms and book</Link>
                )}
              </>
            )
        )}
      </section>

      <section className="space-y-5">
        <h2 className="text-2xl font-bold">Hotel policies</h2>
        {policy ? (
          <dl className="grid gap-5 rounded-2xl border border-gray-200 bg-white p-6 text-base leading-7 text-gray-900 shadow-sm sm:grid-cols-2 sm:p-7">
            <div><dt className="font-semibold text-gray-700">Check-in</dt><dd className="font-medium text-gray-900">from {policy.checkInTime}</dd></div>
            <div><dt className="font-semibold text-gray-700">Check-out</dt><dd className="font-medium text-gray-900">until {policy.checkOutTime}</dd></div>
            <div><dt className="font-semibold text-gray-700">Cancellation</dt><dd className="text-gray-900">{policy.cancellationPolicy}</dd></div>
            <div><dt className="font-semibold text-gray-700">Refunds</dt><dd className="text-gray-900">{policy.refundPolicy}</dd></div>
            {policy.houseRules.length > 0 && (
              <div className="sm:col-span-2"><dt className="font-semibold text-gray-700">House rules</dt>
                <dd><ul className="list-inside list-disc">{policy.houseRules.map((r) => <li key={r}>{r}</li>)}</ul></dd></div>
            )}
          </dl>
        ) : <HotelEmptyState title="No policies published yet" hint="This hotel has not added its policies." />}
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-bold">Guest reviews</h2>
        {/* Kero: replace this block with <HotelReviews hotelId={hotel._id} /> once it is merged. */}
        <HotelEmptyState title="Reviews coming soon" />
      </section>
    </div>
  );
}
