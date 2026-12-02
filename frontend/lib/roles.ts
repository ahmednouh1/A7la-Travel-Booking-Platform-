// Roles exactly as the backend sends them (backend/src/common/role.enum.ts)
export type Role = 'USER' | 'ADMIN' | 'AIRLINE_MOD' | 'HOTEL_MOD';

export const AUTH_COOKIE = 'access_token';

/** Where each role lands after login (and when it opens a page it may not see). */
export function homeFor(role: string): string {
  switch (role) {
    case 'ADMIN':
      return '/admin';
    case 'AIRLINE_MOD':
      return '/moderator/airline';
    case 'HOTEL_MOD':
      return '/moderator/hotel';
    default:
      return '/';
  }
}

type Rule = { prefix: string; roles: Role[] | 'ANY' };

// First match wins, so the more specific prefixes come first.
// 'ANY' = any logged-in user. Pages not listed here are public.
const RULES: Rule[] = [
  { prefix: '/admin', roles: ['ADMIN'] },
  { prefix: '/moderator/airline', roles: ['AIRLINE_MOD'] },
  { prefix: '/moderator/hotel', roles: ['HOTEL_MOD'] },
  { prefix: '/itineraries/public', roles: [] }, // public (empty list = no login needed)
  { prefix: '/itineraries', roles: 'ANY' },
  { prefix: '/bookings', roles: 'ANY' },
  { prefix: '/checkout', roles: 'ANY' },
  { prefix: '/profile', roles: 'ANY' },
  { prefix: '/notifications', roles: 'ANY' },
  { prefix: '/favourites', roles: 'ANY' },
  { prefix: '/blog/new', roles: 'ANY' },
  { prefix: '/blog/mine', roles: 'ANY' },
];

// Dynamic pages that need a login: /flights/[id]/book, /hotels/[id]/book, /blog/[id]/edit
const DYNAMIC_PROTECTED = [/^\/flights\/[^/]+\/book/, /^\/hotels\/[^/]+\/book/, /^\/blog\/[^/]+\/edit/];

/** null = public page, 'ANY' = any logged-in user, otherwise the allowed roles. */
export function accessFor(pathname: string): Role[] | 'ANY' | null {
  for (const rule of RULES) {
    if (pathname === rule.prefix || pathname.startsWith(rule.prefix + '/')) {
      return Array.isArray(rule.roles) && rule.roles.length === 0 ? null : rule.roles;
    }
  }
  return DYNAMIC_PROTECTED.some((re) => re.test(pathname)) ? 'ANY' : null;
}

/** Only allow redirects to our own pages (blocks ?next=https://evil.com). */
export function safeNext(next: string | null | undefined): string | null {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : null;
}
