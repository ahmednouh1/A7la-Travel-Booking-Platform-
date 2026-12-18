import type { Metadata } from 'next';
import { apiServer } from '@/lib/api.server';
import { requireHotelMod, NO_HOTEL_MESSAGE } from '@/lib/moderator-hotel';
import { first } from '@/lib/hotels';
import type { ReviewList } from '@/lib/reviews';
import { ReviewItem } from '@/components/reviews/ReviewItem';
import { ReviewSummary } from '@/components/reviews/HotelReviews';
import { HotelEmptyState } from '@/components/HotelEmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Pagination } from '@/components/Pagination';

export const metadata: Metadata = { title: 'Guest reviews' };
const PAGE_SIZE = 10;

// HTL-26 (optional): the hotel moderator reads the guest reviews of their hotel and replies. Dynamic SSR.
export default async function HotelModeratorReviewsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user, hotelId } = await requireHotelMod();
  if (!hotelId) return <ErrorState message={NO_HOTEL_MESSAGE} />;
  const page = Math.max(1, Number(first((await searchParams).page)) || 1);

  let data: ReviewList;
  try {
    data = await apiServer<ReviewList>(`/hotels/${hotelId}/reviews?page=${page}&limit=${PAGE_SIZE}&sort=newest`);
  } catch (error) {
    return <ErrorState message={error instanceof Error ? error.message : 'Reviews could not be loaded.'} />;
  }

  return (
    <section className="space-y-6">
      {data.total === 0 ? (
        <HotelEmptyState title="No reviews yet" hint="Guests can review your hotel after a completed stay. Their reviews will appear here." />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-5 text-gray-900">
            <ReviewSummary average={data.averageRating} total={data.total} />
            <p className="text-sm text-gray-600">Your replies are shown publicly under each review, and the guest gets a notification.</p>
          </div>
          <ul className="rounded-xl border bg-white px-5 text-gray-900">
            {data.items.map((review) => (
              <ReviewItem key={review._id} review={review} user={user} />
            ))}
          </ul>
          <Pagination page={page} totalPages={Math.max(1, Math.ceil(data.total / PAGE_SIZE))} basePath="/moderator/hotel/reviews" query={{}} variant="dark" />
        </>
      )}
    </section>
  );
}
