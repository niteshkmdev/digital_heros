import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

/**
 * Creates a Drizzle client. No 'server-only' import here, so the seed script
 * (plain Node) can use it too; app code imports `db` from './index' instead.
 */
export function connect(url: string, { max = 10 } = {}) {
  // prepare: false because Supabase's transaction pooler (port 6543) does not support
  // prepared statements; local Postgres works either way
  const client = postgres(url, { prepare: false, max });
  return { db: drizzle(client, { schema, casing: 'snake_case' }), client };
}

export type Db = ReturnType<typeof connect>['db'];
