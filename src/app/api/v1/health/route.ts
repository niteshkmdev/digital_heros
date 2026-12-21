import { connection } from 'next/server';
import { handler } from '@/server/api/handler';

// GET /api/v1/health: used by uptime checks and the deploy smoke test.
export const GET = handler({}, async () => {
  // with Cache Components a GET that reads no request data is prerendered at build;
  // the health check must answer for the running server instead
  await connection();
  return {
    status: 'ok',
    time: new Date().toISOString(),
    version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local',
  };
});
