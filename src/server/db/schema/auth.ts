import { sql } from 'drizzle-orm';
import { boolean, index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { role } from './access';
import { createdAt, updatedAt } from './enums';

/*
 * Better Auth's core tables (user, session, account, verification) in its expected shape,
 * plus our columns. Section 04 checks them against Better Auth's generator.
 * Ids are text, Better Auth's default.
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
    // every new sign-up is a customer (D16); staff are promoted by changing this
    role: text()
      .notNull()
      .default('customer')
      .references(() => role.key, { onUpdate: 'cascade', onDelete: 'restrict' }),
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
