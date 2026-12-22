import { sql } from 'drizzle-orm';
import { bigint, boolean, check, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { createdAt, updatedAt } from './enums';

/*
 * Better Auth's tables (user, session, account, verification, rateLimit) in its expected
 * shape, plus our columns. Ids are text; Better Auth fills them with UUIDs.
 * Roles are static (D16): 'admin' or 'member' (a registered customer). The list lives in
 * src/server/auth/access.ts; the check below keeps the database in step with it.
 */

export const user = pgTable(
  'user',
  {
    id: text().primaryKey(),
    name: text().notNull(),
    email: text().notNull().unique(),
    emailVerified: boolean().notNull().default(false),
    image: text(),
    phone: text(),
    // every new sign-up is a member (customer); admins are promoted with the admin plugin
    role: text().notNull().default('member'),
    // the first admin; other admins cannot change or remove this account (D17)
    isOwner: boolean().notNull().default(false),
    // disabled accounts: same columns as Better Auth's admin plugin
    banned: boolean().notNull().default(false),
    banReason: text(),
    banExpires: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // at most one owner
    uniqueIndex('user_single_owner')
      .on(t.isOwner)
      .where(sql`${t.isOwner}`),
    index('user_role_idx').on(t.role),
    check('user_role_known', sql`${t.role} in ('admin', 'member')`),
    // the owner is always an admin, so ownership cannot outlive a demotion
    check('user_owner_is_admin', sql`not ${t.isOwner} or ${t.role} = 'admin'`),
  ],
).enableRLS();

export const session = pgTable(
  'session',
  {
    id: text().primaryKey(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    token: text().notNull().unique(),
    ipAddress: text(),
    userAgent: text(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    impersonatedBy: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('session_user_idx').on(t.userId)],
).enableRLS();

export const account = pgTable(
  'account',
  {
    id: text().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    // password hash for email sign-in; never selected outside the auth module
    password: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('account_user_idx').on(t.userId)],
).enableRLS();

export const verification = pgTable(
  'verification',
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
).enableRLS();

/** Better Auth's rate limiter, kept in the database so limits hold across serverless instances. */
export const rateLimit = pgTable('rate_limit', {
  id: text().primaryKey(),
  key: text().notNull().unique(),
  count: integer().notNull(),
  // milliseconds since epoch, as Better Auth writes it
  lastRequest: bigint({ mode: 'number' }).notNull(),
}).enableRLS();

/**
 * A customer's saved defaults for checkout (D76): where to deliver and the GSTIN for invoices.
 * Kept apart from `user`, which belongs to Better Auth. Rows are made on first save.
 */
export const customerProfile = pgTable('customer_profile', {
  userId: text()
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  // name, phone, address, city, state, PIN code (same shape as an order's delivery)
  delivery: jsonb(),
  gstin: text(),
  updatedAt: updatedAt(),
}).enableRLS();
