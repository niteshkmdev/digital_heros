import 'server-only';
import { headers } from 'next/headers';
import { forbidden, redirect } from 'next/navigation';
import { cache } from 'react';
import { can, type PermissionCheck } from '@/lib/access';
import { auth, type Session } from './index';

export type SessionUser = Session['user'];

/**
 * The signed-in session for this request, or null. Read from the database on every
 * request (no cookie cache), and de-duplicated within one render with React's cache().
 * Reads headers(), so callers must sit inside <Suspense> under Cache Components.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  // headers() first: auth() may read the clock when it first builds, which prerendering forbids
  const requestHeaders = await headers();
  return auth().api.getSession({ headers: requestHeaders });
});

/** Pages for signed-in people. Not signed in: go to the sign-in page, then come back. */
export async function requireUser(returnTo?: string): Promise<SessionUser> {
  const session = await getSession();
  if (!session) redirect(returnTo ? `/login?next=${encodeURIComponent(returnTo)}` : '/login');
  return session.user;
}

/** Console pages. Signed in without the permission: 403 page, never a hint of what is behind it. */
export async function requirePermission(check: PermissionCheck, returnTo?: string): Promise<SessionUser> {
  const user = await requireUser(returnTo);
  if (!can(user.role, check)) forbidden();
  return user;
}

export const requireAdmin = (returnTo = '/admin') => requirePermission({ dashboard: ['view'] }, returnTo);
