import { boolean, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import { createdAt, updatedAt } from './enums';

/**
 * Roles are data, not code (D16). `key` never changes, so users can point at it
 * and the name can be edited freely. Admin and Customer are system roles: they
 * cannot be deleted or have their permissions changed.
 */
export const role = pgTable('role', {
  key: text().primaryKey(),
  name: text().notNull().unique(),
  description: text().notNull().default(''),
  isSystem: boolean().notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}).enableRLS();

/** One row per granted permission, e.g. "jobs.edit" or "files.download" (list in src/server/access/permissions.ts). */
export const rolePermission = pgTable(
  'role_permission',
  {
    roleKey: text()
      .notNull()
      .references(() => role.key, { onDelete: 'cascade', onUpdate: 'cascade' }),
    permission: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.roleKey, t.permission] })],
).enableRLS();
