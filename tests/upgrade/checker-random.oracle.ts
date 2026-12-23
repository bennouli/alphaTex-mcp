/**
 * The slow run of the checker and the beat limit on random texts. Not part of `npm test`:
 * run `npm run test:oracle` after any change to the checker and before every alphaTab upgrade.
 */
import { describe, expect, it } from 'vitest';
import { check } from '#dist/engine/check/check.js';
import { barCells } from '#dist/bar-cells.js';
import { repeatedBeats } from '#dist/precheck.js';
import { cellsMade, cellsRead } from '../support/cells.js';
import { copiedNotes } from '../support/copied.js';
import { generate, generateChaos } from '../support/gen.js';

function seeds(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index + 1);
}

describe('the checker on random texts', () => {
  it('never fails itself and never loses its mapping, on 3,000 random scores of each kind', () => {
    const texts = seeds(3000).flatMap((seed) => [generate(seed), generateChaos(seed)]);
    const troubled = texts.filter((text) =>
      check(text).errors.some((problem) => problem.id === 'checker-failure' || problem.id === 'mapping-unverified'),
    );
    expect(troubled).toEqual([]);
  });
});

describe('the beat limit on random texts', () => {
  it('never counts less than the notes that the multipliers of the syntax tree repeat', () => {
    const texts = seeds(3000).flatMap((seed) => [generate(seed), generateChaos(seed)]);
    expect(texts.filter((text) => repeatedBeats(text) < copiedNotes(text))).toEqual([]);
  });
});

describe('the count of bar-and-track cells on random texts', () => {
  it('never counts less than the cells that alphaTab makes, in either voice mode, and seldom more than twice as many', () => {
    const texts = seeds(20_000).flatMap((seed) => [generate(seed), generateChaos(seed)]);
    const counts = texts.map((text) => ({ text, counted: barCells(text), made: Math.max(cellsMade(text) || 0, cellsRead(text)) }));
    expect(counts.filter(({ counted, made }) => counted < made)).toEqual([]);
    const ratios = counts.flatMap(({ counted, made }) => (made > 0 ? [counted / made] : [])).sort((a, b) => a - b);
    expect(ratios.length).toBeGreaterThan(30_000);
    expect(ratios[Math.floor(ratios.length / 2)]).toBe(1);
    expect(ratios[Math.floor(ratios.length * 0.95)]).toBeLessThanOrEqual(2);
  });
});
