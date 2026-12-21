import { pgEnum, timestamp, uuid } from 'drizzle-orm/pg-core';

// Shared enums. Values are stored lowercase; labels for people live in the UI.

export const productStatus = pgEnum('product_status', ['draft', 'live', 'archived']);
/** free: width and height within limits; preset: named sizes; fixed: one size (Plans/01-Product-Model.md) */
export const sizingMode = pgEnum('sizing_mode', ['free', 'preset', 'fixed']);
export const optionType = pgEnum('option_type', ['choice', 'toggle', 'text', 'number', 'file']);
/** how a size, choice or add-on changes the price; see the price steps in Plans/01-Product-Model.md */
export const priceMode = pgEnum('price_mode', ['none', 'unit', 'area', 'mult', 'order']);

/** the pipeline from PRD section 11; one order item is one job */
export const jobStage = pgEnum('job_stage', ['quote', 'order', 'artwork', 'proof', 'production', 'completed']);
/** statuses beside the stage (D23) */
export const jobFlag = pgEnum('job_flag', ['none', 'on_hold', 'cancelled']);
export const orderStatus = pgEnum('order_status', ['quote', 'paid', 'cancelled', 'refunded']);
export const paymentStatus = pgEnum('payment_status', ['created', 'authorized', 'captured', 'failed', 'refunded']);

export const proofStatus = pgEnum('proof_status', ['pending', 'approved', 'changes_requested', 'superseded']);
export const proofDecisionKind = pgEnum('proof_decision_kind', ['approved', 'changes_requested', 'forced_approval']);

export const filePurpose = pgEnum('file_purpose', ['artwork', 'logo', 'csv', 'proof', 'output', 'invoice', 'avatar', 'template_background']);
/** pending until the upload is confirmed with a HEAD request and content check (section 05) */
export const fileStatus = pgEnum('file_status', ['pending', 'ready', 'rejected']);

export const templateShape = pgEnum('template_shape', ['rect', 'round', 'oval']);
export const placeholderKind = pgEnum('placeholder_kind', ['text', 'image']);
export const textAlign = pgEnum('text_align', ['left', 'center', 'right']);
export const fitMode = pgEnum('fit_mode', ['shrink', 'none']);

/* column helpers; names become snake_case through the `casing` setting */
export const id = () => uuid().primaryKey().defaultRandom();
export const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
export const updatedAt = () =>
  timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
