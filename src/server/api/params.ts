import { z } from 'zod';
import { notFound } from './errors';

const uuid = z.uuid();

/** A UUID from the route path. Anything else is "not found" (a 500 or a database error would help nobody). */
export function uuidParam(params: Record<string, string | string[] | undefined>, name = 'id'): string {
  const parsed = uuid.safeParse(params[name]);
  if (!parsed.success) throw notFound();
  return parsed.data;
}

/** A job number from the route path: PH-2041, or PH-2040-1 when an order has several items. */
export function jobNumberParam(params: Record<string, string | string[] | undefined>): string {
  const n = String(params.jobNumber ?? '');
  if (!/^PH-\d{1,12}(-\d{1,3})?$/.test(n)) throw notFound('That job was not found.');
  return n;
}
