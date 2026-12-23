/**
 * The slow comparison of the walk with alphaTab itself, on random texts. Not part of `npm test`:
 * run `npm run test:oracle` after any change to the walk and before every alphaTab upgrade.
 */
import { describe, expect, it } from 'vitest';
import { expectWalkEqualsOracle } from '../support/compare.js';
import { generate, generateChaos } from '../support/gen.js';

function seeds(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index + 1);
}

describe('the walk against the private-hook oracle, on random texts', () => {
  it('agrees on 6,000 structured random scores', () => {
    const parsed = seeds(6000).filter((seed) => expectWalkEqualsOracle(generate(seed)) !== null);
    expect(parsed.length).toBeGreaterThan(4000);
  });

  it('agrees on 20,000 token-soup scores (tags, beats and bar lines in random order)', () => {
    const parsed = seeds(20_000).filter((seed) => expectWalkEqualsOracle(generateChaos(seed)) !== null);
    expect(parsed.length).toBeGreaterThan(16_000);
  });
});

