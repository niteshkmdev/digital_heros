import type { Scene } from './scene';
import type { Selection } from '@/lib/pricing';

/** Browser calls to the designs API. Errors carry the server's words and the fields it named. */
export class DesignApiError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
    public readonly fields: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = 'DesignApiError';
  }
}

export type SavedDesign = { id: string; name: string; product: { slug: string; name: string }; templateId: string | null; scene: Scene; selection: Selection; artworkFileId: string | null };
export type DesignPayload = { product: string; templateId: string | null; name: string; scene: Scene; selection: Selection; artworkFileId: string | null };

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } });
  } catch {
    throw new DesignApiError('We could not reach the server. Check your connection and try again.', 'network', 0);
  }
  const body = (await res.json().catch(() => null)) as { data?: T; error?: { code: string; message: string; fields?: Record<string, string[]> } } | null;
  if (body && 'data' in body && body.data !== undefined) return body.data;
  throw new DesignApiError(body?.error?.message ?? 'Something went wrong. Try again.', body?.error?.code ?? 'unknown', res.status, body?.error?.fields);
}

export const createDesign = (payload: DesignPayload) => call<SavedDesign>('/api/v1/designs', { method: 'POST', body: JSON.stringify(payload) });
export const replaceDesign = (id: string, payload: DesignPayload) => call<SavedDesign>(`/api/v1/designs/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
export const fetchDesign = (id: string) => call<SavedDesign>(`/api/v1/designs/${id}`);
