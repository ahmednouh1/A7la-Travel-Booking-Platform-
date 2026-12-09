import type { Metadata } from 'next';
import { apiServer } from '@/lib/api.server';
import { ApiError } from '@/lib/api-error';
import { requireHotelMod, NO_HOTEL_MESSAGE } from '@/lib/moderator-hotel';
import type { HotelPolicy } from '@/lib/hotels';
import { ErrorState } from '@/components/ErrorState';
import { PolicyForm } from './PolicyForm';

export const metadata: Metadata = { title: 'Hotel policies' };

export default async function PoliciesPage() {
  const { hotelId } = await requireHotelMod();
  if (!hotelId) return <ErrorState message={NO_HOTEL_MESSAGE} />;
  let policy: HotelPolicy | null = null;
  try {
    policy = await apiServer<HotelPolicy>(`/hotels/${hotelId}/policies`);
  } catch (error) {
    // 404 just means "not created yet": show the form with defaults.
    if (!(error instanceof ApiError && error.status === 404)) {
      return <ErrorState message={error instanceof Error ? error.message : 'Policies could not be loaded.'} />;
    }
  }
  return <PolicyForm hotelId={hotelId} policy={policy} />;
}
