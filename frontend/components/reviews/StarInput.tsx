'use client';

/** Clickable 1-5 star picker (radio buttons, so it works with the keyboard too). */
export function StarInput({ value, onChange, name = 'rating' }: { value: number; onChange: (v: number) => void; name?: string }) {
  return (
    <div role="radiogroup" aria-label="Rating" className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n} className="cursor-pointer text-2xl" title={`${n} star${n > 1 ? 's' : ''}`}>
          <input type="radio" name={name} value={n} checked={value === n} onChange={() => onChange(n)} className="sr-only" />
          <span className={n <= value ? 'text-amber-500' : 'text-gray-300 hover:text-amber-300'}>★</span>
        </label>
      ))}
    </div>
  );
}
