import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// drizzle-kit does not read .env by itself
if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/server/db/schema/index.ts',
  out: './drizzle',
  casing: 'snake_case',
  // migrations use the direct connection, never the transaction pooler
  dbCredentials: { url: process.env.DIRECT_URL ?? '' },
  strict: true,
  verbose: true,
});
