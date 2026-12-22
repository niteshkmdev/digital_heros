import 'server-only';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { admin } from 'better-auth/plugins';
import { eq } from 'drizzle-orm';
import { ac, roles } from '@/lib/access';
import { db, tables } from '@/server/db';
import { env } from '@/server/env';
import { sendAuthEmail } from '@/server/services/email';
import { ownerGuard } from './owner-guard';

/** Where Better Auth is mounted (AGENTS.md: all API routes live under /api/v1). */
export const AUTH_BASE_PATH = '/api/v1/auth';

function createAuth() {
  const e = env(['BETTER_AUTH_SECRET', 'BETTER_AUTH_URL', 'NEXT_PUBLIC_APP_URL']);
  const { user, session, account, verification, rateLimit } = tables;

  return betterAuth({
    appName: 'PressHouse',
    secret: e.BETTER_AUTH_SECRET,
    baseURL: e.BETTER_AUTH_URL,
    basePath: AUTH_BASE_PATH,
    trustedOrigins: [e.NEXT_PUBLIC_APP_URL],
    database: drizzleAdapter(db(), { provider: 'pg', schema: { user, session, account, verification, rateLimit } }),

    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8, // matches the form hints and the seed rule
      maxPasswordLength: 128,
      autoSignIn: true,
      // D31: verification is asked for but does not block sign-in
      requireEmailVerification: false,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      sendResetPassword: async ({ user, url }) => sendAuthEmail('reset', user, url),
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60,
      sendVerificationEmail: async ({ user, url }) => sendAuthEmail('verify', user, url),
    },

    user: {
      additionalFields: {
        // set only by the seed or an ownership transfer, never from a request body
        isOwner: { type: 'boolean', required: false, defaultValue: false, input: false },
        phone: { type: 'string', required: false, input: true },
      },
    },

    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // extended at most once a day
      // No cookie cache: every request reads the session row, so a ban or a password
      // reset takes effect on the next request rather than minutes later.
    },

    rateLimit: {
      // on in production (Better Auth's default); stored in the database so all serverless instances share it
      storage: 'database',
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
        '/sign-up/email': { window: 60, max: 5 },
        '/request-password-reset': { window: 300, max: 3 },
        '/send-verification-email': { window: 300, max: 3 },
      },
    },

    advanced: {
      cookiePrefix: 'presshouse',
      // UUIDs made here: with 'uuid' Better Auth leaves ids to the database, and these text ids have no default
      database: { generateId: () => crypto.randomUUID() },
    },

    hooks: {
      // owner protection (D17, D32) in front of every admin endpoint
      before: createAuthMiddleware(async (ctx) => {
        if (!ctx.path.startsWith('/admin/')) return;
        const current = await getSessionFromCtx(ctx);
        if (!current) return; // the plugin itself answers 401
        const body = (ctx.body ?? undefined) as Record<string, unknown> | undefined;
        const targetId = typeof body?.userId === 'string' ? body.userId : null;
        const [actorRow] = await db().select({ id: user.id, isOwner: user.isOwner }).from(user).where(eq(user.id, current.user.id));
        const [target] = targetId ? await db().select({ id: user.id, isOwner: user.isOwner }).from(user).where(eq(user.id, targetId)) : [];
        const reason = ownerGuard({ path: ctx.path, actor: actorRow ?? { id: current.user.id, isOwner: false }, target: target ?? null, body });
        if (reason) throw new APIError('FORBIDDEN', { message: reason });
      }),
    },

    plugins: [
      admin({ ac, roles, defaultRole: 'member', adminRoles: ['admin'] }),
      // must be last: lets server actions set auth cookies through next/headers
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
export type Session = Auth['$Infer']['Session'];

/**
 * The Better Auth instance, created on first use (not at import), so builds and
 * routes that never touch auth do not need its environment variables.
 */
let instance: Auth | undefined;
export function auth(): Auth {
  return (instance ??= createAuth());
}
