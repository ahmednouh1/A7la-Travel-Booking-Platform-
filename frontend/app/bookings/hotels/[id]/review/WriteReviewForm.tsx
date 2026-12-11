'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { ErrorState } from '@/components/ErrorState';
import { StarInput } from '@/components/reviews/StarInput';
import { primaryButtonClass } from '@/components/FormField';

export function WriteReviewForm({ bookingId, hotelId }: { bookingId: string; hotelId: string }) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (rating === 0) {
      setError('Choose a rating from 1 to 5 stars.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiClient(`/hotel-bookings/${bookingId}/review`, {
        method: 'POST',
        body: { rating, comment: comment.trim() || undefined },
      });
      router.push(`/hotels/${hotelId}/reviews`);
      router.refresh();
    } catch (err) {
      // e.g. 409 "You have already reviewed this booking", 400 "stay not completed"
      setError(err instanceof ApiError ? err.message : 'Could not send the review.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {error && <ErrorState message={error} />}
      <div className="space-y-1">
        <p className="text-sm font-medium">Your rating</p>
        <StarInput value={rating} onChange={setRating} />
      </div>
      <div className="space-y-1">
        <label htmlFor="comment" className="block text-sm font-medium">
          Comment <span className="font-normal text-gray-500">(optional)</span>
        </label>
        <textarea
          id="comment"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={1000}
          rows={4}
          className="w-full rounded-md border border-gray-300 p-2 text-sm"
          placeholder="What did you like? What could be better?"
        />
        <p className="text-right text-xs text-gray-400">{comment.length}/1000</p>
      </div>
      <button type="submit" disabled={busy} className={primaryButtonClass}>
        {busy ? 'Sending...' : 'Submit review'}
      </button>
    </form>
  );
}
