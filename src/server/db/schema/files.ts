import { sql } from 'drizzle-orm';
import { bigint, check, index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { createdAt, filePurpose, fileStatus, id } from './enums';

/**
 * Every object in S3. Files never pass through the API body: the browser uploads with a
 * presigned request, then the API confirms it and flips status to "ready" (section 05).
 */
export const file = pgTable(
  'file',
  {
    id: id(),
    // null for files the system makes, such as proofs and print outputs
    ownerId: text().references(() => user.id, { onDelete: 'set null' }),
    purpose: filePurpose().notNull(),
    status: fileStatus().notNull().default('pending'),
    // {purpose}/{userId}/{yyyy}/{mm}/{fileId}/{slug}.{ext}
    objectKey: text().notNull().unique(),
    originalName: text().notNull(),
    // lowercase, accents removed, safe characters only (decided in 01)
    slugName: text().notNull(),
    mimeType: text().notNull(),
    sizeBytes: bigint({ mode: 'number' }).notNull(),
    checksum: text(),
    createdAt: createdAt(),
    readyAt: timestamp({ withTimezone: true }),
  },
  (t) => [index('file_owner_idx').on(t.ownerId), check('file_size', sql`${t.sizeBytes} >= 0`)],
).enableRLS();
