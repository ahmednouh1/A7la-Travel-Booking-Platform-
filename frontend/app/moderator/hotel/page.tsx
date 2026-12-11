import type { Metadata } from 'next';
import { apiServer } from '@/lib/api.server';
import { requireHotelMod, NO_HOTEL_MESSAGE } from '@/lib/moderator-hotel';
import type { Hotel } from '@/lib/hotels';
import { ErrorState } from '@/components/ErrorState';
import { HotelProfileForm } from './HotelProfileForm';

export const metadata: Metadata = { title: 'Hotel profile' };

export default async function HotelProfilePage() {
  const { hotelId } = await requireHotelMod();
  if (!hotelId) return <ErrorState message={NO_HOTEL_MESSAGE} />;
  let hotel: Hotel;
  try { hotel = await apiServer<Hotel>(`/hotels/${hotelId}`); }
  catch (error) { return <ErrorState message={error instanceof Error ? error.message : 'Hotel could not be loaded.'} />; }
  return (
    <section className="space-y-4">
      {hotel.status === 'INACTIVE' && <ErrorState message="This hotel is deactivated by an administrator: it is hidden from search and cannot be booked." />}
      <HotelProfileForm hotel={hotel} />
    </section>
  );
}
