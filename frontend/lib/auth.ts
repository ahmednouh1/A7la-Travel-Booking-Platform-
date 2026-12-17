import 'server-only';
import { redirect } from 'next/navigation';
import { getSession, type SessionUser } from './session';
import { homeFor, type Role } from './roles';

/**
 * Server-side page guard. Call it at the top of a protected page's data component (inside <Suspense>).
 * - guest -> /login
 * - wrong role -> that role's home page
 */
export async function requireUser(roles?: Role[]): Promise<SessionUser> {
  const user = await getSession();
  if (!user) redirect('/login');
  if (user.mustChangePassword) redirect('/profile/password'); // ACC-07a: temporary password first
  if (roles && !roles.includes(user.role as Role)) redirect(homeFor(user.role));
  return user;
}
