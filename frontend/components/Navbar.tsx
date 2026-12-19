import { ThemeToggle } from './ThemeToggle';
import Link from 'next/link';
import { getSession } from '@/lib/session';
import { LogoutButton } from './LogoutButton';
import { NotificationBell } from './NotificationBell';
import { VerifyEmailBanner } from './VerifyEmailBanner';
import { NavLinks, type NavLink } from './NavLinks';
/** If the backend is down we show the guest navbar instead of crashing every page. */
async function safeSession() {
  try {
    return await getSession();
  } catch {
    return null;
  }
}

// Public links: everyone (guests included) can search and browse.
const PUBLIC_LINKS: NavLink[] = [
  { href: '/flights/search', label: 'Flights' },
  { href: '/hotels/search', label: 'Hotels' },
  { href: '/itineraries/public', label: 'Explore trips' },
  { href: '/blog', label: 'Blog' },
];

const GUEST_LINKS: NavLink[] = [{ href: '/itineraries', label: 'My itineraries' }];

// Extra links per role (ACC-19: each role sees its own area).
const ROLE_LINKS: Record<string, NavLink[]> = {
  USER: [
    { href: '/itineraries', label: 'My itineraries' },
    { href: '/bookings/flights', label: 'Flight bookings' },
    { href: '/bookings/hotels', label: 'Hotel bookings' },
    { href: '/favourites', label: '♥ Favourites' },
  ],
  AIRLINE_MOD: [{ href: '/moderator/airline', label: 'Airline dashboard' }],
  HOTEL_MOD: [{ href: '/moderator/hotel', label: 'Hotel dashboard' }],
  ADMIN: [{ href: '/admin', label: 'Admin dashboard' }],
};

export async function Navbar() {
  const user = await safeSession();
  const links = [...PUBLIC_LINKS, ...(user ? (ROLE_LINKS[user.role] ?? []) : GUEST_LINKS)];

  return (
    <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/90 backdrop-blur supports-[backdrop-filter]:bg-white/75">
      <nav className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
          <Link href="/" className="mr-2 flex items-center gap-2 text-base font-bold tracking-tight text-gray-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="currentColor">
                <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" />
              </svg>
            </span>
            A7la Travel
          </Link>
          <NavLinks links={links} />
        </div>
        <div className="flex items-center gap-2 text-sm">
          <ThemeToggle />
          {user ? (
            <>
              <NotificationBell />
              <Link
                href="/profile"
                title={`My profile (${user.email})`}
                className="flex items-center gap-2 rounded-full p-1 text-gray-700 hover:bg-gray-100 2xl:pr-3"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gray-900 text-xs font-semibold uppercase text-white" aria-hidden="true">
                  {user.email.charAt(0)}
                </span>
                <span className="hidden max-w-44 truncate 2xl:inline">{user.email}</span>
              </Link>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link href="/login" className="rounded-md px-3 py-1.5 font-medium text-gray-700 hover:bg-gray-100">Log in</Link>
              <Link href="/register" className="rounded-lg bg-blue-600 px-3.5 py-1.5 font-medium text-white shadow-sm hover:bg-blue-700">Register</Link>
            </>
          )}
        </div>
      </nav>
      {user && user.emailVerified === false && <VerifyEmailBanner email={user.email} />}
    </header>
  );
}
