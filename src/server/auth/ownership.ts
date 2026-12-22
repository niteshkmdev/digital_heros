import { isAdmin } from '@/lib/access';
import { notFound as apiNotFound } from '@/server/api/errors';

type Actor = { id: string; role?: string | null };

/**
 * Customer data check (PRD: a customer never sees another customer's data).
 * Admins pass. Anyone else gets 404, not 403, so ids of other people's
 * orders or files cannot be probed.
 */
export function assertOwner<T extends { userId: string | null } | null | undefined>(
  resource: T,
  actor: Actor,
  what = 'That item',
): asserts resource is NonNullable<T> {
  if (!resource) throw apiNotFound(`${what} was not found.`);
  if (isAdmin(actor.role)) return;
  if (resource.userId !== actor.id) throw apiNotFound(`${what} was not found.`);
}
