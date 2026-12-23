/** Runs the trials that are still missing and stops when going on makes no sense. */
import type { TrialKey } from './plan.ts';
import type { Prompt } from './prompts.ts';
import type { Runner } from './runner.ts';
import type { Store } from './store.ts';
import type { Outside, OutsideReason } from './stream.ts';

export interface RunEnd {
  /** Trials finished by this run. */
  readonly finished: number;
  /** Trials that were there already. */
  readonly kept: number;
  /** Why the run stopped before its end, or null. */
  readonly stopped: Outside | null;
  /** Trials without a result, whether they were tried or not. */
  readonly open: number;
}

export interface RunOptions {
  readonly prompts: readonly Prompt[];
  readonly runner: Runner;
  readonly store: Store;
  /** How many trials run side by side. */
  readonly jobs: number;
  readonly say: (line: string) => void;
}

/** The next trial would end the same way. */
const hopeless: ReadonlySet<OutsideReason> = new Set(['usage-limit', 'sign-in']);
/** So many trials in a row that do not count show a fault of the set-up. */
const MAX_FAILURES_IN_A_ROW = 3;

/** A trial in one line. */
export function nameOf({ prompt, model, arm, trial }: TrialKey): string {
  return [prompt, model, arm, trial].join(' ');
}

/** Splits the trials into those with a result and those without. */
async function openTrials(keys: readonly TrialKey[], store: Store): Promise<TrialKey[]> {
  const done = await Promise.all(keys.map((key) => store.has(key)));
  return keys.filter((_, index) => !done[index]);
}

export async function runTrials(keys: readonly TrialKey[], { prompts, runner, store, jobs, say }: RunOptions): Promise<RunEnd> {
  const texts = new Map(prompts.map(({ id, prompt }) => [id, prompt]));
  const open = await openTrials(keys, store);
  const queue = [...open];
  let finished = 0;
  let failuresInARow = 0;
  let stopped: Outside | null = null;

  async function runOne(key: TrialKey, prompt: string): Promise<void> {
    const startedAt = new Date().toISOString();
    const outcome = await runner.run({ prompt, model: key.model, arm: key.arm });
    if (outcome.kind === 'answer') {
      await store.save({ key, startedAt, answer: outcome });
      finished += 1;
      failuresInARow = 0;
      const { turns, seconds, costUsd } = outcome.usage;
      say([nameOf(key) + ': ' + outcome.ended, turns + ' turns', seconds.toFixed(0) + ' s', costUsd.toFixed(4) + ' USD'].join(', '));
      return;
    }
    await store.note(key, startedAt, outcome);
    failuresInARow += 1;
    say(nameOf(key) + ': not counted, ' + outcome.reason + ' (' + outcome.detail + ')');
    if (hopeless.has(outcome.reason) || failuresInARow >= MAX_FAILURES_IN_A_ROW) stopped ||= outcome;
  }

  async function work(): Promise<void> {
    for (let key = queue.shift(); key; key = stopped ? undefined : queue.shift()) await runOne(key, texts.get(key.prompt) as string);
  }

  await Promise.all(Array.from({ length: jobs }, work));
  return { finished, kept: keys.length - open.length, stopped, open: open.length - finished };
}
