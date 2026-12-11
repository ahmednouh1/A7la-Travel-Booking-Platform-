/** Read-only star rating, e.g. ★★★★☆ with an accessible label. */
export function Stars({ rating, size = 'text-base' }: { rating: number; size?: string }) {
  const rounded = Math.round(rating);
  return (
    <span className={`${size} text-amber-500`} role="img" aria-label={`${rating} out of 5 stars`}>
      {'★'.repeat(rounded)}
      <span className="text-gray-300">{'★'.repeat(5 - rounded)}</span>
    </span>
  );
}
