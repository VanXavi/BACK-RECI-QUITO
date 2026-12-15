import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/integration/**/*.int-spec.ts'],
    setupFiles: ['./test/helpers/setup-env.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
