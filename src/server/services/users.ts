import 'server-only';
import { randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import type { RoleKey } from '@/lib/access';
import { badRequest, forbidden, notFound } from '@/server/api/errors';
import { auth } from '@/server/auth';
import { db, tables } from '@/server/db';
import { env } from '@/server/env';
import { sendAuthEmail } from './email';

const { user } = tables;
const INVITE_LIFETIME_S = 60 * 60 * 24 * 3; // 3 days, longer than a normal reset link

/**
 * Staff invite (D26): creates the account through Better Auth's admin endpoint (so its
 * permission check and the owner guard run), then emails a "set your password" link.
 * The link is a normal reset token with a longer life, so /reset-password handles it.
 */
export async function inviteUser(input: { email: string; name: string; role: RoleKey }, headers: Headers) {
  const { user: created } = await auth().api.createUser({
    headers,
    // a random password nobody knows; the invitee replaces it through the link
    body: { email: input.email, name: input.name, role: input.role, password: randomBytes(24).toString('base64url') },
  });

  const token = randomBytes(24).toString('base64url');
  const ctx = await auth().$context;
  await ctx.internalAdapter.createVerificationValue({
    identifier: `reset-password:${token}`, // the same key Better Auth's reset endpoint looks up
    value: created.id,
    expiresAt: new Date(Date.now() + INVITE_LIFETIME_S * 1000),
  });
  const { NEXT_PUBLIC_APP_URL } = env(['NEXT_PUBLIC_APP_URL']);
  await sendAuthEmail('invite', created, `${NEXT_PUBLIC_APP_URL}/reset-password?token=${token}`);
  return { id: created.id, email: created.email, name: created.name, role: input.role };
}

/**
 * Hands ownership (D17) to another admin. Only the current owner may do it,
 * checked against the database rather than the session.
 */
export async function transferOwnership(actorId: string, targetId: string) {
  return db().transaction(async (tx) => {
    const [actor] = await tx.select({ isOwner: user.isOwner }).from(user).where(eq(user.id, actorId));
    // checked first, so a non-owner always gets 403 whatever they send
    if (!actor?.isOwner) throw forbidden('Only the owner can transfer ownership.');
    if (actorId === targetId) throw badRequest('You are already the owner.', 'already_owner');
    const [target] = await tx.select({ id: user.id, role: user.role, banned: user.banned, name: user.name }).from(user).where(eq(user.id, targetId));
    if (!target) throw notFound('That user was not found.');
    if (target.role !== 'admin') throw badRequest('Make this person an admin first, then transfer ownership.', 'not_admin');
    if (target.banned) throw badRequest('This account is disabled. Re-enable it first.', 'banned');
    // one owner at a time (unique index), so the old owner is cleared before the new one is set
    await tx
      .update(user)
      .set({ isOwner: false })
      .where(and(eq(user.id, actorId), eq(user.isOwner, true)));
    await tx.update(user).set({ isOwner: true }).where(eq(user.id, targetId));
    return { ownerId: target.id, name: target.name };
  });
}
