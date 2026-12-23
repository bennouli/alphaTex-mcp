import { expect } from 'vitest';
import { beatsMatchScore } from '#dist/engine/check/verify-walk.js';
import { walkTree, type Walk } from '#dist/engine/check/walk.js';
import { parseWithOracle } from './oracle.js';

/**
 * Compares the walk with what alphaTab really did, for one text. Returns the walk, or null when
 * alphaTab did not accept the text. Missing oracle hooks fail the test: they never skip it.
 */
export function expectWalkEqualsOracle(alphatex: string): Walk | null {
  const { score, tree, record } = parseWithOracle(alphatex);
  expect(record.hooksOk, 'the oracle hooks are missing: alphaTab internals changed').toBe(true);
  if (!score || !tree) return null;
  const walk = walkTree(tree);
  const context = JSON.stringify(alphatex);
  expect(
    walk.bars.map((bar) => [bar.track, bar.staff, bar.bar, bar.voice]),
    'bar nodes of ' + context,
  ).toEqual(record.barNodes.map((real) => [real.bar.staff.track.index, real.bar.staff.index, real.bar.index, real.voiceIndex]));
  const realBars = new Map(record.tags.map((real) => [real.meta, real.bar]));
  const barTags = walk.tags.filter((tag) => tag.kind === 'bar');
  expect(barTags.length, 'number of bar tags of ' + context).toBe(record.tags.length);
  expect(
    barTags.map((tag) => [tag.tag, tag.track, tag.staff, tag.bar]),
    'bar tags of ' + context,
  ).toEqual(
    barTags.map((tag) => {
      const real = realBars.get(tag.meta);
      return [tag.tag, real?.staff.track.index, real?.staff.index, real?.index];
    }),
  );
  expect(beatsMatchScore(walk, score), 'the run-time guard for ' + context).toBe(true);
  return walk;
}
