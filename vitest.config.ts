import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // exact patterns: a bare '@' key would also catch scoped packages such as '@vitest/runner'
    alias: [
      { find: /^@\//, replacement: fileURLToPath(new URL('./src/', import.meta.url)) },
      // 'server-only' throws outside the Next server bundle; tests run plain Node
      { find: /^server-only$/, replacement: fileURLToPath(new URL('./src/test/server-only-stub.ts', import.meta.url)) },
    ],
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // integration tests need the database, Mailpit and a running dev server: npm run test:int
    exclude: [...configDefaults.exclude, 'src/**/*.int.test.ts'],
  },
});
