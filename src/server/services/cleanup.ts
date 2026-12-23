import 'server-only';
import { and, eq, lt, sql } from 'drizzle-orm';
import { db, tables } from '@/server/db';
import { purgeStaleUploads } from './files';
import { deleteRun } from './outputs';

const { apiLimit, rateLimit, outputRun, orderItem, jobEvent } = tables;

/** Print files of a finished job are kept this long; they can be made again from the frozen artwork. */
export const RUN_KEEP_DAYS = 30;
const DAY = 24 * 3600 * 1000;

/** Daily housekeeping. Each part is small and safe to run twice. */
export async function cleanUp(now = new Date()) {
  const uploads = await purgeStaleUploads(now);

  const cutoff = new Date(now.getTime() - RUN_KEEP_DAYS * DAY);
  const old = await db()
    .selectDistinct({ id: outputRun.id })
    .from(outputRun)
    .innerJoin(orderItem, eq(outputRun.itemId, orderItem.id))
    .innerJoin(jobEvent, and(eq(jobEvent.itemId, orderItem.id), eq(jobEvent.toStage, 'completed')))
    .where(and(eq(orderItem.stage, 'completed'), lt(jobEvent.createdAt, cutoff)))
    // a few per day keeps the function inside its time limit
    .limit(10);
  for (const run of old) await deleteRun(run.id);

  const limits = await db()
    .delete(apiLimit)
    .where(lt(apiLimit.windowStart, new Date(now.getTime() - DAY)))
    .returning({ key: apiLimit.key });
  // Better Auth's own table stores the time in milliseconds
  const authLimits = await db()
    .delete(rateLimit)
    .where(sql`${rateLimit.lastRequest} < ${now.getTime() - DAY}`)
    .returning({ id: rateLimit.id });

  return { uploads, runs: old.length, limits: limits.length + authLimits.length };
}
