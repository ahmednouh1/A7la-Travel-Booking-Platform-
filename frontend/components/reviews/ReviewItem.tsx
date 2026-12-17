import type { SessionUser } from '@/lib/session';
import { authorId, authorName, formatDate, type Review } from '@/lib/reviews';
import { Stars } from './Stars';
import { ReviewActions } from './ReviewActions';
import { ReplyControls } from './ReplyControls';

export function ReviewItem({ review, user }: { review: Review; user: SessionUser | null }) {
  const isAuthor = !!user && authorId(review) === user.userId;
  const isAdmin = user?.role === 'ADMIN';
  // HTL-26: only the moderator of THIS hotel may reply (the backend checks this again)
  const isHotelMod = user?.role === 'HOTEL_MOD' && !!user.providerId && user.providerId === String(review.hotelId);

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
      {review.reply && !isHotelMod && (
        <div className="mt-3 rounded-md border-l-4 border-blue-500 bg-blue-50 px-3 py-2 text-sm text-gray-800">
          <p className="font-medium text-blue-800">
            Reply from the hotel <span className="font-normal text-gray-500">· {formatDate(review.reply.repliedAt)}</span>
          </p>
          <p className="mt-1 whitespace-pre-line">{review.reply.text}</p>
        </div>
      )}
      {isHotelMod && <ReplyControls review={review} />}
    </li>
  );
}
