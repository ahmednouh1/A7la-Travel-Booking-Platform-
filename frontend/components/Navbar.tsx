import Link from 'next/link';
import { getSession } from '@/lib/session';
import { LogoutButton } from './LogoutButton';

/** If the backend is down we show the guest navbar instead of crashing every page. */
async function safeSession() {
  try {
    return await getSession();
  } catch {
    return null;
  }
}

export async function Navbar() {
  const user = await safeSession();

  return (
    <header className="border-b">
      <nav className="mx-auto flex max-w-6xl items-center justify-between p-4">
        <div className="flex items-center gap-6">
          <Link href="/" className="font-bold">A7la Travel</Link>
          <Link href="/itineraries/public" className="text-sm hover:underline">Explore trips</Link>
          {user && <Link href="/itineraries" className="text-sm hover:underline">My itineraries</Link>}
        </div>
        <div className="flex items-center gap-3 text-sm">
          {user ? (
            <>
              <span className="text-gray-500">{user.email}</span>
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
    </header>
  );
}
