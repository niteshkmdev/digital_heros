import { z } from 'zod';
import { notFound } from './errors';

const uuid = z.uuid();

/** A UUID from the route path. Anything else is "not found" (a 500 or a database error would help nobody). */
export function uuidParam(params: Record<string, string | string[] | undefined>, name = 'id'): string {
  const parsed = uuid.safeParse(params[name]);
  if (!parsed.success) throw notFound();
  return parsed.data;
}
