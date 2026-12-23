import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Tests import the built modules, so that Node loads them itself and c8 can count their lines.
    // Taken from the current directory, so that mutator's copies of the project test their own build.
    alias: { '#dist': resolve('dist') },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/global-setup.ts'],
    setupFiles: ['tests/support/flush-coverage.ts'],
    testTimeout: 30_000,
    server: { deps: { external: [/\/dist\//] } },
  },
});
