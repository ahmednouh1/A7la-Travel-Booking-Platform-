const GRADIENTS = [
  'from-[#081230] via-[#14307a] to-[#0e7a6f]',
  'from-amber-400 via-orange-500 to-rose-600',
  'from-[#14307a] via-[#7a4a8c] to-[#f0a45e]',
  'from-emerald-500 via-teal-600 to-cyan-800',
  'from-sky-500 via-blue-700 to-indigo-900',
  'from-rose-400 via-fuchsia-600 to-violet-800',
];

/** Coloured cover for a trip card. The colour comes from the title, so it never changes. */
export function TripCover({ title, country, badge }: { title: string; country: string; badge: string }) {
  let hash = 0;
  for (const ch of title) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <div className={`relative h-24 overflow-hidden bg-gradient-to-br ${GRADIENTS[hash % GRADIENTS.length]}`}>
      <svg viewBox="0 0 200 60" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-10 w-full text-black/20" aria-hidden="true">
        <path d="M0 60V40l30-8 25 6 30-14 30 10 25-6 30 8 30-4v28z" fill="currentColor" />
      </svg>
      <svg viewBox="0 0 24 24" className="absolute right-4 top-3 h-7 w-7 text-white/40" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" />
        <path d="M9 4v14M15 6v14" />
      </svg>
      <span className="absolute left-4 top-3 rounded-full bg-black/25 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white backdrop-blur">
        {country}
      </span>
      <span className="absolute bottom-3 left-4 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-gray-800">{badge}</span>
    </div>
  );
}
