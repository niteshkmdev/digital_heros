import { createHash, timingSafeEqual } from 'node:crypto';
import { handler } from '@/server/api/handler';
import { unauthorized } from '@/server/api/errors';
import { cleanUp } from '@/server/services/cleanup';
import { env } from '@/server/env';

const digest = (s: string) => createHash('sha256').update(s).digest();

// GET /api/v1/cron/cleanup: run once a day by Vercel Cron, which sends CRON_SECRET as a bearer token
export const GET = handler({}, async ({ req }) => {
  const { CRON_SECRET } = env(['CRON_SECRET']);
  // hashing first gives equal lengths, so the comparison takes the same time for any guess
  if (!timingSafeEqual(digest(req.headers.get('authorization') ?? ''), digest(`Bearer ${CRON_SECRET}`))) throw unauthorized();
  return cleanUp();
});
