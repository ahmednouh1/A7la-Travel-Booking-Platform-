import type { Metadata } from 'next';
import { Suspense } from 'react';
import { apiServer } from '@/lib/api.server';
import { requireHotelMod, NO_HOTEL_MESSAGE } from '@/lib/moderator-hotel';
import type { Room } from '@/lib/hotels';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { RoomsManager } from './RoomsManager';

export const metadata: Metadata = { title: 'Manage rooms' };

export default function RoomsPage() {
  return (
    <Suspense fallback={<Loading label="Loading hotel rooms..." className="text-base text-gray-700 dark:text-gray-200" />}>
      <RoomsContent />
    </Suspense>
  );
}

async function RoomsContent() {
  const { hotelId } = await requireHotelMod();
  if (!hotelId) return <ErrorState message={NO_HOTEL_MESSAGE} />;
  let rooms: Room[];
  try {
    rooms = (await apiServer<{ rooms: Room[] }>(`/hotels/${hotelId}/rooms`)).rooms;
  } catch (error) {
    return <ErrorState message={error instanceof Error ? error.message : 'Rooms could not be loaded.'} />;
  }
  return <RoomsManager hotelId={hotelId} rooms={rooms} />;
}
