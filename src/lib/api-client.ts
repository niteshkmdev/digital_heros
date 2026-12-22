/**
 * Browser calls to our own API. Errors carry the server's plain words, its code and the fields
 * it named, so screens can show them next to the right input.
 */
export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
    public readonly fields: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export async function apiCall<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: init.method ?? (init.body ? 'POST' : 'GET'),
      headers: { 'content-type': 'application/json' },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiClientError('We could not reach the server. Check your connection and try again.', 'network', 0);
  }
  const body = (await res.json().catch(() => null)) as { data?: T; error?: { code: string; message: string; fields?: Record<string, string[]> } } | null;
  if (body && 'data' in body && body.data !== undefined) return body.data;
  throw new ApiClientError(body?.error?.message ?? 'Something went wrong. Try again.', body?.error?.code ?? 'unknown', res.status, body?.error?.fields);
}
