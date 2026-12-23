import { expect, test } from 'vitest';
import { pairedInterval } from '../src/bootstrap.ts';

const pairs = (count: number, baseline: number, server: number) => Array.from({ length: count }, () => ({ baseline, server }));

test('without pairs there is no interval', () => {
  expect(pairedInterval([])).toBeNull();
});

test('when every prompt differs by the same amount, the interval is that amount', () => {
  expect(pairedInterval(pairs(5, 0.25, 0.75))).toEqual({ difference: 0.5, low: 0.5, high: 0.5 });
});

test('the interval comes close to the one of theory', () => {
  // 18 of 30 prompts gain a full point: mean 0.6, standard error sqrt(0.6 * 0.4 / 30) = 0.0894.
  const interval = pairedInterval([...pairs(18, 0, 1), ...pairs(12, 1, 1)]);
  expect(interval?.difference).toBeCloseTo(0.6, 10);
  expect(Math.abs((interval?.low as number) - (0.6 - 1.96 * 0.0894))).toBeLessThan(0.04);
  expect(Math.abs((interval?.high as number) - (0.6 + 1.96 * 0.0894))).toBeLessThan(0.04);
});

test('the pairs stay together: prompts that are hard in both arms do not widen the interval', () => {
  expect(pairedInterval([...pairs(10, 0, 0), ...pairs(10, 1, 1)])).toEqual({ difference: 0, low: 0, high: 0 });
});

test('the same trials give the same interval, and another seed another one', () => {
  const mixed = [...pairs(7, 0, 1), ...pairs(6, 1, 0), ...pairs(4, 0.5, 0.75)];
  expect(pairedInterval(mixed)).toEqual(pairedInterval(mixed));
  expect(pairedInterval(mixed, 50, 2)).not.toEqual(pairedInterval(mixed, 50, 1));
});
