import { defineConfig } from 'vitest/config';

// Integration tests: real HTTP against `npm run dev`, real database and Mailpit (npm run db:up).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.int.test.ts'],
    // the tests share accounts and run in order
    fileParallelism: false,
    sequence: { concurrent: false },
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
