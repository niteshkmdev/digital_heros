import { integer, jsonb, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { id } from './enums';

/** Platform settings changed in the admin console, such as delivery mode and business details (D20, D24). */
export const setting = pgTable('setting', {
  key: text().primaryKey(),
  value: jsonb().notNull(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
  updatedBy: text().references(() => user.id, { onDelete: 'set null' }),
}).enableRLS();

/** Reusable lists (materials, ink colours, finishes). Products copy entries into options; prices stay per product. */
export const settingsList = pgTable('settings_list', {
  id: id(),
  key: text().notNull().unique(),
  name: text().notNull(),
}).enableRLS();

export const settingsListItem = pgTable(
  'settings_list_item',
  {
    id: id(),
    listId: uuid()
      .notNull()
      .references(() => settingsList.id, { onDelete: 'cascade' }),
    label: text().notNull(),
    sort: integer().notNull().default(0),
  },
  (t) => [unique('settings_list_item_label').on(t.listId, t.label)],
).enableRLS();
