import { index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/** Request counters for the API rate limits (section 15). One row per bucket and caller; old rows are cleaned daily. */
export const apiLimit = pgTable(
  'api_limit',
  {
    key: text().primaryKey(),
    windowStart: timestamp({ withTimezone: true }).notNull().defaultNow(),
    count: integer().notNull(),
  },
  (t) => [index('api_limit_window_idx').on(t.windowStart)],
).enableRLS();
