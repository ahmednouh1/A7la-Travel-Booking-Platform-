import { NextResponse, type NextRequest } from 'next/server';
import { AUTH_COOKIE, accessFor, homeFor } from '@/lib/roles';

/**
 * OPTIMISTIC check only, so users are redirected before a protected page loads.
 * We read the role from the JWT payload WITHOUT verifying the signature (the secret stays on the backend).
 * The real security is the backend: every protected endpoint checks the token, the role and ownership,
 * and protected pages also call requireUser() on the server.
 */
function readRole(token: string | undefined): string | null {
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now()) return null; // expired
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const access = accessFor(pathname);
  if (!access) return NextResponse.next(); // public page

  const role = readRole(request.cookies.get(AUTH_COOKIE)?.value);
  if (!role) {
    const login = new URL('/login', request.url);
    login.searchParams.set('next', pathname + search);
    return NextResponse.redirect(login);
  }
  if (access !== 'ANY' && !access.includes(role as never)) {
    return NextResponse.redirect(new URL(homeFor(role), request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Skip Next.js internals and files like /favicon.ico or /logo.svg
  matcher: ['/((?!_next/static|_next/image|.*\\..*).*)'],
};
