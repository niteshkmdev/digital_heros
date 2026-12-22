import 'server-only';
import { z } from 'zod';

/**
 * Server environment, validated with Zod.
 *
 * Each module asks only for the variables it uses, e.g. `env('DATABASE_URL')`.
 * A missing or malformed value fails at first use with the variable's name, while
 * the build and unrelated routes keep working before later sections add their secrets.
 * Every variable here must also be listed in `.env.example`.
 */
const secret = z.string().min(32, 'must be at least 32 characters');

const schema = {
  NEXT_PUBLIC_APP_URL: z.url(),
  DATABASE_URL: z.url(),
  DIRECT_URL: z.url(),
  BETTER_AUTH_SECRET: secret,
  BETTER_AUTH_URL: z.url(),
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().positive(),
  // optional: servers without login (Mailpit locally) leave both empty
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  EMAIL_FROM: z.string().min(3),
  S3_REGION: z.string().min(1),
  S3_BUCKET: z.string().min(3),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  // optional: only S3-compatible providers need an endpoint
  S3_ENDPOINT: z.union([z.url(), z.literal('')]).optional(),
  // all three blank means the local stand-in gateway, outside production only (D62)
  RAZORPAY_KEY_ID: z.string(),
  RAZORPAY_KEY_SECRET: z.string(),
  RAZORPAY_WEBHOOK_SECRET: z.string(),
  INTERNAL_JOB_SECRET: secret,
  SEED_ADMIN_EMAIL: z.email(),
  SEED_ADMIN_PASSWORD: z.string().min(10),
  SEED_CUSTOMER_EMAIL: z.email(),
  SEED_CUSTOMER_PASSWORD: z.string().min(10),
} as const;

// variables where an empty value is allowed and means "not used"
const OPTIONAL = new Set<string>(['S3_ENDPOINT', 'SMTP_USER', 'SMTP_PASSWORD', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET']);

export type EnvKey = keyof typeof schema;
export type Env<K extends EnvKey> = { [P in K]: z.infer<(typeof schema)[P]> };

export class EnvError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Environment is not set up: ${problems.join('; ')}. See .env.example.`);
    this.name = 'EnvError';
  }
}

/** Returns the requested variables, validated. `source` is for tests. */
export function env<K extends EnvKey>(keys: K[], source: Record<string, string | undefined> = process.env): Env<K> {
  const out: Record<string, unknown> = {};
  const problems: string[] = [];
  for (const key of keys) {
    // an empty value in .env counts as missing
    const raw = source[key] === '' && !OPTIONAL.has(key) ? undefined : source[key];
    const result = schema[key].safeParse(raw);
    if (result.success) out[key] = result.data;
    else problems.push(raw === undefined ? `${key} is missing` : `${key} ${result.error.issues[0]?.message ?? 'is invalid'}`);
  }
  if (problems.length) throw new EnvError(problems);
  return out as Env<K>;
}
