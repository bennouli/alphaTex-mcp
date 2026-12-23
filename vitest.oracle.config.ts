import { mergeConfig } from 'vitest/config';
import base from './vitest.config.js';

/** The slow comparisons with alphaTab's internals: `npm run test:oracle`. */
export default mergeConfig(base, { test: { include: ['tests/upgrade/**/*.oracle.ts'], testTimeout: 600_000 } });
