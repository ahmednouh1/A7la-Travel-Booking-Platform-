import { Suspense } from 'react';
import Link from 'next/link';
import { apiServer } from '@/lib/api.server';
import { getSession } from '@/lib/session';
import type { ReviewList } from '@/lib/reviews';
import { ErrorState } from '@/components/ErrorState';
import { ReviewItem } from './ReviewItem';
import { Stars } from './Stars';

/**
 * HTL-24: reviews block for the hotel details page (Hamza Gomaa: just drop <HotelReviews hotelId={id} /> in your page).
 * Shows the average + the latest reviews, and links to the full list at /hotels/[id]/reviews.
 */
export function HotelReviews({ hotelId, limit = 3 }: { hotelId: string; limit?: number }) {
  return (
    <section aria-labelledby="reviews-title" className="space-y-3">
      <h2 id="reviews-title" className="text-xl font-semibold">
        Guest reviews
      </h2>
      {/* Reads the session cookie, so it must stream inside Suspense (Cache Components). */}
      <Suspense fallback={<p className="text-sm text-gray-500">Loading reviews...</p>}>
        <ReviewsContent hotelId={hotelId} limit={limit} />
      </Suspense>
    </section>
  );
}

async function ReviewsContent({ hotelId, limit }: { hotelId: string; limit: number }) {
  let data: ReviewList;
  try {
    data = await apiServer<ReviewList>(`/hotels/${hotelId}/reviews?page=1&limit=${limit}&sort=newest`);
  } catch {
    return <ErrorState message="Could not load the reviews." />;
  }
  const user = await getSession().catch(() => null);

  if (data.total === 0) {
    return <p className="text-sm text-gray-500">No reviews yet. Guests can review the hotel after their stay.</p>;
  }

  return (
    <>
      <ReviewSummary average={data.averageRating} total={data.total} />
      <ul>
        {data.items.map((review) => (
          <ReviewItem key={review._id} review={review} user={user} />
        ))}
      </ul>
      {data.total > data.items.length && (
        <Link href={`/hotels/${hotelId}/reviews`} className="text-sm text-blue-600 hover:underline">
          See all {data.total} reviews &rarr;
        </Link>
      )}
    </>
  );
}

export function ReviewSummary({ average, total }: { average: number | null; total: number }) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-3xl font-semibold">{average?.toFixed(1) ?? '-'}</span>
      <div>
        <Stars rating={average ?? 0} />
        <p className="text-xs text-gray-500">
          {total} review{total === 1 ? '' : 's'}
        </p>
      </div>
    </div>
  );
}
