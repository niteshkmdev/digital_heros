import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@/server/auth';

// Better Auth's endpoints (sign-up, sign-in, reset, admin/*) under /api/v1/auth.
// Its own responses and error shape are kept, since the browser client expects them.
const handle = (req: Request) => toNextJsHandler(auth()).POST(req);
export const GET = (req: Request) => toNextJsHandler(auth()).GET(req);
export const POST = handle;
