import base from './vitest.config.js';

/**
 * Packs the package, installs it into an empty folder and uses it there: `npm run test:package`.
 * It runs alone, because packing builds dist/ anew under the feet of the other tests, and it needs the npm registry.
 */
export default { ...base, test: { ...base.test, include: ['tests/package/**/*.package.ts'], testTimeout: 60_000, hookTimeout: 600_000 } };
