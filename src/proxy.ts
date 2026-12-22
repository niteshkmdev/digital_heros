import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Optimistic redirect only: with no session cookie at all, send people to sign in
 * and bring them back afterwards. It never decides access; the layouts and every
 * API route check the real session (and role) on the server.
 */
export function proxy(request: NextRequest) {
  if (getSessionCookie(request, { cookiePrefix: 'presshouse' })) return NextResponse.next();
  const login = new URL('/login', request.url);
  login.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ['/account/:path*', '/admin/:path*'],
};
