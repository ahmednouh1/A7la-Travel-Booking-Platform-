import type { Metadata } from 'next';
import { apiServer } from '@/lib/api.server';
import { requireHotelMod, NO_HOTEL_MESSAGE } from '@/lib/moderator-hotel';
import type { Room, RoomNight } from '@/lib/hotels';
import { HotelEmptyState } from '@/components/HotelEmptyState';
import { ErrorState } from '@/components/ErrorState';
import { AvailabilityCalendar } from './AvailabilityCalendar';

export const metadata: Metadata = { title: 'Room availability' };

export default async function AvailabilityPage() {
  const { hotelId } = await requireHotelMod();
  if (!hotelId) return <ErrorState message={NO_HOTEL_MESSAGE} />;
  let rooms: Room[];
  let availability: RoomNight[];
  try {
    [{ rooms }, { availability }] = await Promise.all([
      apiServer<{ rooms: Room[] }>(`/hotels/${hotelId}/rooms`),
      apiServer<{ availability: RoomNight[] }>(`/hotels/${hotelId}/availability`),
    ]);
  } catch (error) {
    return <ErrorState message={error instanceof Error ? error.message : 'Availability could not be loaded.'} />;
  }
  if (rooms.length === 0) return <HotelEmptyState title="Add a room first" hint="Create rooms under the Rooms tab, then open dates for them here." />;
  return <AvailabilityCalendar hotelId={hotelId} rooms={rooms} nights={availability} />;
}
