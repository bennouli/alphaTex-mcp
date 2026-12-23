/** The interval of the paired difference between the arms. */

/** What one prompt scored in each arm: the share of its trials that passed. */
export interface Pair {
  readonly baseline: number;
  readonly server: number;
}

export interface Interval {
  /** The mean of server minus baseline. */
  readonly difference: number;
  readonly low: number;
  readonly high: number;
}

/** mulberry32: a small generator of numbers from 0 up to 1, so that a report comes out the same every time. */
function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function mean(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * The 95% percentile interval of the mean paired difference. The prompts are drawn, not the trials:
 * trials of one prompt are not independent of each other. Null without a pair.
 */
export function pairedInterval(pairs: readonly Pair[], resamples = 10_000, seed = 1): Interval | null {
  if (pairs.length === 0) return null;
  const differences = pairs.map(({ baseline, server }) => server - baseline);
  const random = randomFrom(seed);
  const draw = () => differences[Math.floor(random() * differences.length)] as number;
  const means = Array.from({ length: resamples }, () => mean(differences.map(draw))).sort((a, b) => a - b);
  const at = (share: number) => means[Math.round(share * (resamples - 1))] as number;
  return { difference: mean(differences), low: at(0.025), high: at(0.975) };
}
