import type { ReactNode } from 'react';
import Link from 'next/link';

const SECTIONS = [
  { href: '/moderator/airline', label: 'Airline profile' },
  { href: '/moderator/airline/flights', label: 'Flights' },
  { href: '/moderator/airline/flights/new', label: 'New flight' },
  { href: '/moderator/airline/policies', label: 'Baggage & cancellation' },
];

// Airline moderator dashboard (FLT-01 to FLT-09, FLT-29). Access: proxy.ts + requireAirlineId() on every page.
export default function AirlineModeratorLayout({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-6 py-4">
      <nav aria-label="Airline dashboard sections" className="flex flex-wrap gap-2 border-b pb-3">
        {SECTIONS.map((s) => (
          <Link key={s.href} href={s.href} className="rounded-md px-3 py-1.5 text-sm hover:bg-gray-100 dark:hover:bg-gray-800">
            {s.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
