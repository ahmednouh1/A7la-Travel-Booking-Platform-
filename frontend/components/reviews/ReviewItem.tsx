import type { SessionUser } from '@/lib/session';
import { authorId, authorName, formatDate, type Review } from '@/lib/reviews';
import { Stars } from './Stars';
import { ReviewActions } from './ReviewActions';

export function ReviewItem({ review, user }: { review: Review; user: SessionUser | null }) {
  const isAuthor = !!user && authorId(review) === user.userId;
  const isAdmin = user?.role === 'ADMIN';

  return (
    <li className="border-b py-4 last:border-b-0">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="font-medium">{authorName(review)}</span>
          {isAuthor && <span className="rounded bg-blue-50 px-1.5 text-xs text-blue-700">You</span>}
        </div>
        <span className="text-xs text-gray-500">{formatDate(review.createdAt)}</span>
      </div>
      <Stars rating={review.rating} size="text-sm" />
      {review.comment && <p className="mt-1 whitespace-pre-line text-sm text-gray-700">{review.comment}</p>}
      {/* Youssef: <ReportButton targetType="REVIEW" targetId={review._id} /> goes here (GEN-09) */}
      {(isAuthor || isAdmin) && <ReviewActions review={review} canEdit={isAuthor} />}
    </li>
  );
}
