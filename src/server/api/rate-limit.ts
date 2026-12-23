import 'server-only';
import { sql } from 'drizzle-orm';
import { db, tables } from '@/server/db';
import { ApiError } from './errors';

/** `max` requests per `seconds`, counted per caller inside the bucket `name`. */
export type Limit = { name: string; max: number; seconds: number };

/** Applied to every changing request that does not name its own limit. */
export const WRITE_LIMIT: Limit = { name: 'write', max: 120, seconds: 60 };

export const LIMITS = {
  quote: { name: 'quote', max: 120, seconds: 60 },
  upload: { name: 'upload', max: 30, seconds: 60 },
  design: { name: 'design', max: 60, seconds: 60 },
  pay: { name: 'pay', max: 10, seconds: 60 },
  decision: { name: 'decision', max: 20, seconds: 60 },
  mail: { name: 'mail', max: 10, seconds: 300 },
} satisfies Record<string, Limit>;

/** The visitor's address. Vercel sets x-forwarded-for itself, so the first entry cannot be faked there. */
export const clientIp = (req: Request) => req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';

/**
 * Counts this request and says how long to wait if it is one too many. One atomic upsert, so two
 * serverless instances cannot both let the last request through.
 */
export async function hit(limit: Limit, subject: string): Promise<{ ok: boolean; retryAfter: number }> {
  const { apiLimit: t } = tables;
  const expired = sql`${t.windowStart} <= now() - make_interval(secs => ${limit.seconds})`;
  const [row] = await db()
    .insert(t)
    .values({ key: `${limit.name}:${subject}`, count: 1 })
    .onConflictDoUpdate({
      target: t.key,
      set: {
        count: sql`case when ${expired} then 1 else ${t.count} + 1 end`,
        windowStart: sql`case when ${expired} then now() else ${t.windowStart} end`,
      },
    })
    .returning({
      count: t.count,
      retryAfter: sql<number>`greatest(1, ceil(extract(epoch from ${t.windowStart} + make_interval(secs => ${limit.seconds}) - now())))::int`,
    });
  return { ok: row.count <= limit.max, retryAfter: row.retryAfter };
}

/** Throws 429 when the caller is over the limit. Production only, like Better Auth's own limits. */
export async function enforceLimit(limit: Limit, subject: string) {
  if (process.env.NODE_ENV !== 'production') return;
  const { ok, retryAfter } = await hit(limit, subject);
  if (!ok) throw new ApiError(429, 'too_many_requests', `Too many requests. Wait ${retryAfter} seconds and try again.`, undefined, retryAfter);
}
