import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { ApiError } from '@/lib/api-error';
import { apiServer } from '@/lib/api.server';
import { inputCls, nightsBetween, parseStay, primaryBtn, todayISO, type AvailableRoomsResponse, type Hotel } from '@/lib/hotels';
import { HotelEmptyState } from '@/components/HotelEmptyState';
import { ErrorState } from '@/components/ErrorState';
import { BookingForm } from './BookingForm';

export const metadata: Metadata = { title: 'Book rooms' };

export default async function BookHotelPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireUser(['USER']);
  const { id } = await params;
  const stay = parseStay(await searchParams);

  let hotel: Hotel;
  try {
    hotel = await apiServer<Hotel>(`/hotels/${id}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    return <Shell><ErrorState message={error instanceof Error ? error.message : 'Hotel could not be loaded.'} /></Shell>;
  }

  if (hotel.status !== 'ACTIVE') {
    return <Shell name={hotel.name} id={id}><ErrorState message="This hotel is not accepting bookings right now." /></Shell>;
  }

  if (!stay.ready) {
    return (
      <Shell name={hotel.name} id={id}>
        {stay.error && <ErrorState message={stay.error} />}
        <form method="get" className="flex flex-wrap items-end gap-5 rounded-2xl border border-gray-200 bg-white p-6 text-gray-900 sm:p-7">
          <div className="min-w-40 flex-1"><label className="mb-2 block text-base font-semibold text-gray-900" htmlFor="checkIn">Check-in</label>
            <input id="checkIn" name="checkIn" type="date" required min={todayISO()} defaultValue={stay.checkIn} className={inputCls} /></div>
          <div className="min-w-40 flex-1"><label className="mb-2 block text-base font-semibold text-gray-900" htmlFor="checkOut">Check-out</label>
            <input id="checkOut" name="checkOut" type="date" required min={stay.checkIn || todayISO()} defaultValue={stay.checkOut} className={inputCls} /></div>
          <div className="w-full sm:w-36"><label className="mb-2 block text-base font-semibold text-gray-900" htmlFor="guests">Guests</label>
            <input id="guests" name="guests" type="number" min={1} max={20} required defaultValue={stay.guests} className={inputCls} /></div>
          <button className={primaryBtn} type="submit">Show rooms</button>
        </form>
      </Shell>
    );
  }

  let data: AvailableRoomsResponse;
  try {
    data = await apiServer<AvailableRoomsResponse>(
      `/hotels/${id}/rooms/available?${new URLSearchParams({ checkIn: stay.checkIn, checkOut: stay.checkOut, guests: String(stay.guests) })}`,
    );
  } catch (error) {
    return <Shell name={hotel.name} id={id}><ErrorState message={error instanceof Error ? error.message : 'Rooms could not be loaded.'} /></Shell>;
  }

  return (
    <Shell name={hotel.name} id={id}>
      {data.availableRooms.length === 0 ? (
        <HotelEmptyState title="No rooms available for these dates" hint="Go back and try different dates."
          action={<Link href={`/hotels/${id}`} className={primaryBtn}>Change dates</Link>} />
      ) : (
        <BookingForm
          hotelId={id}
          rooms={data.availableRooms}
          checkIn={stay.checkIn}
          checkOut={stay.checkOut}
          guests={stay.guests}
          nights={nightsBetween(stay.checkIn, stay.checkOut)}
        />
      )}
    </Shell>
  );
}

function Shell({ name, id, children }: { name?: string; id?: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full min-w-0 max-w-[calc(100vw_-_4rem)] lg:max-w-4xl space-y-8 px-4 py-10 text-gray-900 dark:text-gray-100 sm:px-6">
      <header>
        {id && <Link href={`/hotels/${id}`} className="text-base font-medium text-blue-700 hover:text-blue-900 hover:underline dark:text-blue-300 dark:hover:text-blue-200">← Back to hotel</Link>}
        <h1 className="mt-2 text-3xl font-bold tracking-tight">{name ? `Book ${name}` : 'Book a hotel'}</h1>
      </header>
      {children}
    </div>
  );
}
