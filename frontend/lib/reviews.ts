/** A review as returned by GET /hotels/:id/reviews (author populated with first + last name). */
export type Review = {
  _id: string;
  userId: { _id: string; firstName?: string; lastName?: string } | string;
  hotelId: string;
  bookingId: string;
  rating: number;
  comment: string;
  /** HTL-26 (optional): the hotel's public answer */
  reply?: { text: string; repliedAt: string } | null;
  createdAt: string;
  updatedAt: string;
};

export type ReviewList = {
  items: Review[];
  total: number;
  page: number;
  limit: number;
  averageRating: number | null;
};

export const REVIEW_SORTS = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'rating', label: 'Highest rating' },
] as const;

export function authorId(review: Review): string {
  return typeof review.userId === 'string' ? review.userId : review.userId._id;
}

export function authorName(review: Review): string {
  if (typeof review.userId === 'string') return 'Traveler';
  const { firstName = '', lastName = '' } = review.userId;
  // Privacy: show first name + last initial only
  return `${firstName} ${lastName ? lastName[0] + '.' : ''}`.trim() || 'Traveler';
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
