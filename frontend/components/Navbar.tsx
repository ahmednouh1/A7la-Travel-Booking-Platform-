import Link from 'next/link';
import { getSession } from '@/lib/session';
import { LogoutButton } from './LogoutButton';
import { NotificationBell } from './NotificationBell';
import { VerifyEmailBanner } from './VerifyEmailBanner';
/** If the backend is down we show the guest navbar instead of crashing every page. */
async function safeSession() {
  try {
    return await getSession();
  } catch {
    return null;
  }
}

type NavLink = { href: string; label: string };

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
    <header className="border-b">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link href="/" className="font-bold">A7la Travel</Link>
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="text-sm hover:underline">
              {link.label}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-3 text-sm">
          {user ? (
            <>
              <NotificationBell />
              <Link href="/profile" className="text-gray-600 hover:underline" title="My profile">
                {user.email}
              </Link>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link href="/login" className="hover:underline">Login</Link>
              <Link href="/register" className="rounded bg-blue-600 px-3 py-1 text-white">Register</Link>
            </>
          )}
        </div>
      </nav>
      {user && user.emailVerified === false && <VerifyEmailBanner email={user.email} />}
    </header>
  );
}
