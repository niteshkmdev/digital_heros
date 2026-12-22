/**
 * Owner protection rules (D17, D32) for Better Auth's admin endpoints.
 * A pure function so every rule is unit tested; the auth hook loads the actor
 * and target from the database and throws when this returns a reason.
 */
export type GuardUser = { id: string; isOwner: boolean };

export type GuardInput = {
  /** endpoint path without the base path, e.g. "/admin/set-role" */
  path: string;
  actor: GuardUser;
  /** the account the request acts on, when the body names one */
  target: GuardUser | null;
  body: Record<string, unknown> | undefined;
};

// endpoints that change another account; reading (list, get) is not restricted here
const CHANGES_TARGET = new Set([
  '/admin/set-role',
  '/admin/ban-user',
  '/admin/unban-user',
  '/admin/remove-user',
  '/admin/set-user-password',
  '/admin/update-user',
  '/admin/revoke-user-sessions',
]);

// endpoints that would lock an account out if pointed at yourself
const LOCKS_OUT = new Set(['/admin/set-role', '/admin/ban-user', '/admin/remove-user']);

// these fields have their own guarded endpoint (or none at all), so update-user may not touch them
const PROTECTED_FIELDS = ['role', 'isOwner', 'banned', 'banReason', 'banExpires', 'email', 'emailVerified'];

/** Returns why the request is refused, or null when it may go ahead. */
export function ownerGuard({ path, actor, target, body }: GuardInput): string | null {
  if (path === '/admin/impersonate-user') return 'Signing in as another user is turned off.';

  if (path === '/admin/create-user') {
    const data = (body?.data ?? {}) as Record<string, unknown>;
    if ('isOwner' in data) return 'Ownership can only be given by transferring it.';
    return null;
  }

  if (path === '/admin/update-user') {
    const data = (body?.data ?? {}) as Record<string, unknown>;
    const blocked = PROTECTED_FIELDS.filter((f) => f in data);
    if (blocked.length) return `These fields cannot be changed here: ${blocked.join(', ')}.`;
  }

  if (!target || !CHANGES_TARGET.has(path)) return null;

  if (target.id === actor.id && LOCKS_OUT.has(path)) {
    return actor.isOwner
      ? 'The owner account cannot be demoted, banned or removed. Transfer ownership first.'
      : 'You cannot demote, ban or remove your own account.';
  }
  if (target.isOwner && !actor.isOwner) return 'Only the owner can change the owner account.';
  return null;
}
