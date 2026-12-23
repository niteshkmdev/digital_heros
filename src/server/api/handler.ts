import 'server-only';
import { APIError as AuthError } from 'better-auth/api';
import { z } from 'zod';
import { can, type PermissionCheck } from '@/lib/access';
import { auth as betterAuth } from '@/server/auth';
import type { SessionUser } from '@/server/auth/session';
import { ApiError, invalid, badRequest, forbidden, unauthorized, type FieldErrors } from './errors';
import { clientIp, enforceLimit, WRITE_LIMIT, type Limit } from './rate-limit';

/**
 * Wraps a route handler so every route behaves the same way:
 * - query and JSON body are parsed with Zod before the handler runs
 * - the handler returns plain data, sent as `{ data }` (or a Response for special cases)
 * - expected errors (ApiError) keep their status; anything else is a 500 with a reference id
 * - every response carries `x-request-id`, also written to the server log on failure
 * - `auth` checks the session before anything else: 'user' (signed in), 'admin',
 *   or a permission such as `{ job: ['update'] }`. 401 without a session, 403 without
 *   the permission. Ownership of customer data is checked in the route with assertOwner().
 * - changing requests (and any route naming a `limit`) are rate limited per user, or per IP
 */
type Params = Record<string, string | string[] | undefined>;
type RouteContext = { params?: Promise<Params> };

export type AuthRule = 'user' | 'admin' | PermissionCheck;

export type HandlerContext<B, Q, A = undefined> = {
  req: Request;
  body: B;
  query: Q;
  params: Params;
  requestId: string;
  /** the signed-in user; always present when the route sets `auth` */
  user: A extends AuthRule ? SessionUser : SessionUser | null;
};

type Config<B extends z.ZodType | undefined, Q extends z.ZodType | undefined, A extends AuthRule | undefined> = {
  body?: B;
  query?: Q;
  auth?: A;
  /** overrides the default limit on changing requests; `false` for a route with its own protection */
  limit?: Limit | false;
};
type Out<T> = T extends z.ZodType ? z.infer<T> : undefined;

/** Return this from a handler to choose the status, e.g. 201 after creating something. */
export class Reply<T> {
  constructor(
    public readonly data: T,
    public readonly status = 200,
  ) {}
}
export const created = <T>(data: T) => new Reply(data, 201);

const fieldErrors = (error: z.ZodError): FieldErrors => {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.length ? issue.path.join('.') : '_';
    (out[key] ??= []).push(issue.message);
  }
  return out;
};

const json = (payload: unknown, status: number, requestId: string) =>
  Response.json(payload, { status, headers: { 'x-request-id': requestId, 'cache-control': 'no-store' } });

/** Looks up the session for this request and applies the route's rule. */
async function checkAuth(req: Request, rule: AuthRule | undefined): Promise<SessionUser | null> {
  if (!rule) return null;
  const session = await betterAuth().api.getSession({ headers: req.headers });
  if (!session) throw unauthorized();
  const check: PermissionCheck | null = rule === 'user' ? null : rule === 'admin' ? { dashboard: ['view'] } : rule;
  if (check && !can(session.user.role, check)) throw forbidden();
  return session.user;
}

export function handler<B extends z.ZodType | undefined = undefined, Q extends z.ZodType | undefined = undefined, A extends AuthRule | undefined = undefined>(
  config: Config<B, Q, A>,
  fn: (ctx: HandlerContext<Out<B>, Out<Q>, A>) => Promise<unknown> | unknown,
) {
  return async (req: Request, context?: RouteContext): Promise<Response> => {
    const requestId = crypto.randomUUID();
    try {
      // who is asking comes first: no point validating input for someone who may not send it
      const user = await checkAuth(req, config.auth);
      const limit = config.limit ?? (req.method === 'GET' ? false : WRITE_LIMIT);
      if (limit) await enforceLimit(limit, user?.id ?? clientIp(req));
      let query: unknown = undefined;
      if (config.query) {
        const parsed = config.query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
        if (!parsed.success) throw invalid(fieldErrors(parsed.error));
        query = parsed.data;
      }
      let body: unknown = undefined;
      if (config.body) {
        let raw: unknown;
        try {
          raw = await req.json();
        } catch {
          throw badRequest('Send a JSON body.', 'invalid_json');
        }
        const parsed = config.body.safeParse(raw);
        if (!parsed.success) throw invalid(fieldErrors(parsed.error));
        body = parsed.data;
      }
      const params = (await context?.params) ?? {};
      const result = await fn({
        req,
        body: body as Out<B>,
        query: query as Out<Q>,
        params,
        requestId,
        user: user as HandlerContext<Out<B>, Out<Q>, A>['user'],
      });
      if (result instanceof Response) {
        result.headers.set('x-request-id', requestId);
        return result;
      }
      if (result instanceof Reply) return json({ data: result.data }, result.status, requestId);
      return json({ data: result ?? null }, 200, requestId);
    } catch (error) {
      if (error instanceof ApiError) {
        const res = json({ error: { code: error.code, message: error.message, ...(error.fields && { fields: error.fields }) } }, error.status, requestId);
        if (error.retryAfter) res.headers.set('retry-after', String(error.retryAfter));
        return res;
      }
      // Better Auth calls made from a route (auth().api.*) fail with their own error type;
      // 4xx ones are expected (e.g. email already used) and keep their status and code
      if (error instanceof AuthError && error.statusCode < 500) {
        const code = String(error.body?.code ?? error.status).toLowerCase();
        return json({ error: { code, message: error.body?.message ?? error.message } }, error.statusCode, requestId);
      }
      // unexpected: log the details, show the customer only a reference
      console.error(`[api] ${req.method} ${new URL(req.url).pathname} failed, request ${requestId}`, error);
      return json(
        { error: { code: 'internal_error', message: `Something went wrong on our side. If it keeps happening, quote reference ${requestId}.` } },
        500,
        requestId,
      );
    }
  };
}
