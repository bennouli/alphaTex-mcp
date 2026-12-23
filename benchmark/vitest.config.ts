import { defineConfig } from 'vitest/config';

/** A config of its own: the one of the package builds dist/ before every run, and these tests take dist/ as it is. */
export default defineConfig({
  root: import.meta.dirname,
  // The caches would put a node_modules/ with absolute paths into this folder.
  test: {
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/support/flush-coverage.ts'],
    testTimeout: 30_000,
    fsModuleCache: false,
    // Node loads the sources itself, as it does outside the tests, and so c8 can count their lines.
    server: { deps: { external: [/\/src\/.*\.ts$/] } },
  },
});
