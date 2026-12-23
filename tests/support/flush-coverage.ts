import { takeCoverage } from 'node:v8';
import { afterAll } from 'vitest';

/**
 * Vitest ends its test processes in a way that does not let Node write its coverage, so every
 * test file writes it when it is done. Without NODE_V8_COVERAGE (plain `npm test`) this does nothing.
 */
afterAll(() => {
  takeCoverage();
});
