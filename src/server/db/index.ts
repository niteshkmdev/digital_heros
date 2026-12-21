import 'server-only';
import { env } from '@/server/env';
import { connect, type Db } from './connect';

// One pool per server instance. In development the module reloads on every edit,
// so the pool is kept on globalThis to avoid opening a new one each time.
const cache = globalThis as unknown as { presshouseDb?: Db };

/** The app's database. Connects on first use, so a missing DATABASE_URL fails with its name. */
export function db(): Db {
  if (!cache.presshouseDb) cache.presshouseDb = connect(env(['DATABASE_URL']).DATABASE_URL).db;
  return cache.presshouseDb;
}

export * as tables from './schema';
