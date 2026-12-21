import 'server-only';
import { z } from 'zod';
import { ApiError, invalid, badRequest, type FieldErrors } from './errors';

/**
 * Wraps a route handler so every route behaves the same way:
 * - query and JSON body are parsed with Zod before the handler runs
 * - the handler returns plain data, sent as `{ data }` (or a Response for special cases)
 * - expected errors (ApiError) keep their status; anything else is a 500 with a reference id
 * - every response carries `x-request-id`, also written to the server log on failure
 *
 * Session, role and ownership checks are added here in section 04.
 */
type Params = Record<string, string | string[] | undefined>;
type RouteContext = { params?: Promise<Params> };

export type HandlerContext<B, Q> = {
  req: Request;
  body: B;
  query: Q;
  params: Params;
  requestId: string;
};

type Config<B extends z.ZodType | undefined, Q extends z.ZodType | undefined> = { body?: B; query?: Q };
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

export function handler<B extends z.ZodType | undefined = undefined, Q extends z.ZodType | undefined = undefined>(
  config: Config<B, Q>,
  fn: (ctx: HandlerContext<Out<B>, Out<Q>>) => Promise<unknown> | unknown,
) {
  return async (req: Request, context?: RouteContext): Promise<Response> => {
    const requestId = crypto.randomUUID();
    try {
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
      const result = await fn({ req, body: body as Out<B>, query: query as Out<Q>, params, requestId });
      if (result instanceof Response) {
        result.headers.set('x-request-id', requestId);
        return result;
      }
      if (result instanceof Reply) return json({ data: result.data }, result.status, requestId);
      return json({ data: result ?? null }, 200, requestId);
    } catch (error) {
      if (error instanceof ApiError) {
        return json({ error: { code: error.code, message: error.message, ...(error.fields && { fields: error.fields }) } }, error.status, requestId);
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
