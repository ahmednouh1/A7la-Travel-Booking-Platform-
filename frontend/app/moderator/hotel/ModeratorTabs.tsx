'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/moderator/hotel', label: 'Profile' },
  { href: '/moderator/hotel/rooms', label: 'Rooms' },
  { href: '/moderator/hotel/availability', label: 'Availability' },
  { href: '/moderator/hotel/policies', label: 'Policies' },
  { href: '/moderator/hotel/reservations', label: 'Reservations' },
  { href: '/moderator/hotel/reviews', label: 'Reviews' },
];

export function ModeratorTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Hotel dashboard" className="flex flex-wrap gap-2 border-b border-gray-600">
      {TABS.map((tab) => {
        const active = tab.href === '/moderator/hotel' ? pathname === tab.href : pathname.startsWith(tab.href);
        return (
          <Link key={tab.href} href={tab.href} aria-current={active ? 'page' : undefined}
            className={`-mb-px border-b-2 px-5 py-3 text-base ${active ? 'border-blue-700 font-semibold text-blue-700 dark:border-blue-400 dark:text-blue-300' : 'border-transparent text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'}`}>
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
