import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { formatDate } from '@/lib/reviews';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { WriteReviewForm } from './WriteReviewForm';

export const metadata: Metadata = { title: 'Review your stay' };

type Props = { params: Promise<{ id: string }> };

type HotelBooking = {
  _id: string;
  hotelId: string | { _id: string; name?: string };
  checkIn: string;
  checkOut: string;
  bookingStatus: string;
};

// Same rule as the backend: only a CONFIRMED booking whose check-out date has passed
function isStayCompleted(booking: HotelBooking): boolean {
  return booking.bookingStatus === 'CONFIRMED' && new Date(booking.checkOut) <= new Date();
}

// HTL-23: a traveler reviews the hotel of one of their bookings. Dynamic SSR (private data).
export default function ReviewBookingPage(props: Props) {
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Review your stay</h1>
      <Suspense fallback={<Loading />}>
        <ReviewBookingContent {...props} />
      </Suspense>
    </div>
  );
}

async function ReviewBookingContent({ params }: Props) {
  await requireUser(['USER']);
  const { id } = await params;

  let booking: HotelBooking;
  try {
    booking = await apiServer<HotelBooking>(`/hotel-bookings/${id}`);
  } catch {
    return <ErrorState message="Booking not found." />;
  }
  const hotelId = typeof booking.hotelId === 'string' ? booking.hotelId : booking.hotelId._id;
  const hotel = await apiServer<{ name: string }>(`/hotels/${hotelId}`).catch(() => null);

  const stayCompleted = isStayCompleted(booking);

  return (
    <>
      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm text-sm">
        <p className="font-medium">{hotel?.name ?? 'Hotel'}</p>
        <p className="text-gray-500">
          {formatDate(booking.checkIn)} &ndash; {formatDate(booking.checkOut)}
        </p>
      </div>
      {stayCompleted ? (
        <WriteReviewForm bookingId={id} hotelId={hotelId} />
      ) : (
        <ErrorState
          message={
            booking.bookingStatus !== 'CONFIRMED'
              ? 'Only confirmed (paid) bookings can be reviewed.'
              : `You can review this hotel after your check-out on ${formatDate(booking.checkOut)}.`
          }
        />
      )}
      <Link href={`/hotels/${hotelId}/reviews`} className="text-sm text-blue-600 hover:underline">
        See this hotel&apos;s reviews
      </Link>
    </>
  );
}
