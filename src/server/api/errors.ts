/**
 * Errors a route can throw on purpose. The API wrapper turns them into
 * `{ error: { code, message, fields? } }` with the matching HTTP status.
 * Anything else becomes a 500 without internal details.
 */
export type FieldErrors = Record<string, string[]>;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields?: FieldErrors,
    /** seconds, sent as Retry-After with a 429 */
    public readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const badRequest = (message: string, code = 'bad_request') => new ApiError(400, code, message);
export const unauthorized = (message = 'Sign in to continue.') => new ApiError(401, 'unauthorized', message);
export const forbidden = (message = 'You do not have permission to do this.') => new ApiError(403, 'forbidden', message);
export const notFound = (message = 'Not found.') => new ApiError(404, 'not_found', message);
export const conflict = (message: string, code = 'conflict') => new ApiError(409, code, message);
export const invalid = (fields: FieldErrors, message = 'Some fields need attention.') => new ApiError(422, 'validation_failed', message, fields);
