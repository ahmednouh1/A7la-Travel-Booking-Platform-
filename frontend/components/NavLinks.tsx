'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export type NavLink = { href: string; label: string };

/** Navbar links with the current section highlighted. */
export function NavLinks({ links }: { links: NavLink[] }) {
  const pathname = usePathname();
  // the longest matching link wins, so /itineraries/public highlights "Explore trips", not "My itineraries"
  const active = links
    .filter((link) => pathname === link.href || pathname.startsWith(`${link.href}/`) || (link.href.endsWith('/search') && pathname.startsWith(link.href.replace(/\/search$/, ''))))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <>
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={link.href === active ? 'page' : undefined}
          className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${
            link.href === active ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
          }`}
        >
          {link.label}
        </Link>
      ))}
    </>
  );
}
