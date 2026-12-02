import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { apiServer } from '@/lib/api.server';
import { ApiError } from '@/lib/api-error';
import { getSession } from '@/lib/session';
import { REVIEW_SORTS, type ReviewList } from '@/lib/reviews';
import { ReviewItem } from '@/components/reviews/ReviewItem';
import { ReviewSummary } from '@/components/reviews/HotelReviews';
import { Pagination } from '@/components/Pagination';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';

export const metadata: Metadata = { title: 'Hotel reviews' };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string; sort?: string }>;
};

const PAGE_SIZE = 10;

// HTL-24: all reviews of one hotel, public. Dynamic SSR (depends on page + sort in the URL).
export default function HotelReviewsPage(props: Props) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Suspense fallback={<Loading label="Loading reviews..." />}>
        <ReviewsPageContent {...props} />
      </Suspense>
    </div>
  );
}

async function ReviewsPageContent({ params, searchParams }: Props) {
  const { id } = await params;
  const query = await searchParams;
  const page = Math.max(1, Number(query.page) || 1);
  const sort = REVIEW_SORTS.some((s) => s.value === query.sort) ? query.sort! : 'newest';

  let hotel: { name: string; city?: string };
  let data: ReviewList;
  try {
    [hotel, data] = await Promise.all([
      apiServer<{ name: string; city?: string }>(`/hotels/${id}`),
      apiServer<ReviewList>(`/hotels/${id}/reviews?page=${page}&limit=${PAGE_SIZE}&sort=${sort}`),
    ]);
  } catch (error) {
    const notFound = error instanceof ApiError && (error.status === 404 || error.status === 400);
    return <ErrorState message={notFound ? 'This hotel does not exist.' : 'Could not load the reviews. Please try again.'} />;
  }
  const user = await getSession().catch(() => null);

  return (
    <>
      <div>
        <Link href={`/hotels/${id}`} className="text-sm text-blue-600 hover:underline">
          &larr; Back to {hotel.name}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Reviews of {hotel.name}</h1>
        {hotel.city && <p className="text-sm text-gray-500">{hotel.city}</p>}
      </div>

      {data.total === 0 ? (
        <EmptyState title="No reviews yet" hint="Guests can review this hotel after a completed stay." />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ReviewSummary average={data.averageRating} total={data.total} />
            <nav aria-label="Sort reviews" className="flex gap-2 text-sm">
              {REVIEW_SORTS.map((s) => (
                <Link
                  key={s.value}
                  href={`/hotels/${id}/reviews?sort=${s.value}`}
                  aria-current={s.value === sort ? 'true' : undefined}
                  className={`rounded-md border px-3 py-1 ${s.value === sort ? 'border-blue-600 bg-blue-600 text-white' : 'hover:bg-gray-50'}`}
                >
                  {s.label}
                </Link>
              ))}
            </nav>
          </div>
          <ul className="rounded-md border px-4">
            {data.items.map((review) => (
              <ReviewItem key={review._id} review={review} user={user} />
            ))}
          </ul>
          <Pagination page={page} totalPages={Math.ceil(data.total / PAGE_SIZE)} basePath={`/hotels/${id}/reviews`} query={{ sort }} />
        </>
      )}
    </>
  );
}
