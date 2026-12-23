/** Whether a parsed score is what the prompt asked for, as far as a machine can tell. */
import type { Prompt } from './prompts.ts';

/** What the checks need from a score that alphaTab parsed. */
export interface ScoreFacts {
  readonly tracks: number;
  /** In order. */
  readonly bars: readonly { readonly signature: string; readonly pickup: boolean; readonly freeTime: boolean }[];
}

export interface OnTask {
  readonly tracks: boolean;
  readonly bars: boolean;
  readonly timeSignatures: boolean;
  /** No pickup bar, unless the prompt asks for one. A pickup bar switches off errors of length. */
  readonly pickup: boolean;
  /** No bar in free time, unless the prompt asks for one. Free time switches off errors of length. */
  readonly freeTime: boolean;
}

/** Whether all of `wanted` appear in `found` in their order. Others may stand between them. */
function appearInOrder(wanted: readonly string[], found: readonly string[]): boolean {
  let next = 0;
  for (const one of found) if (one === wanted[next]) next += 1;
  return next === wanted.length;
}

/** The signatures of the bars, each named once for as long as it holds. */
export function signaturesOf({ bars }: ScoreFacts): string[] {
  return bars.map(({ signature }) => signature).filter((signature, index, all) => signature !== all[index - 1]);
}

export function onTask(score: ScoreFacts, wanted: Prompt): OnTask {
  return {
    tracks: score.tracks === wanted.tracks,
    bars: score.bars.filter(({ pickup }) => !pickup).length >= wanted.bars,
    timeSignatures: appearInOrder(wanted.timeSignatures, signaturesOf(score)),
    pickup: wanted.pickupAllowed || !score.bars.some(({ pickup }) => pickup),
    freeTime: wanted.freeTimeAllowed || !score.bars.some(({ freeTime }) => freeTime),
  };
}

/** The names of the checks that failed. */
export function offTask(checks: OnTask): (keyof OnTask)[] {
  return (Object.keys(checks) as (keyof OnTask)[]).filter((name) => !checks[name]);
}
