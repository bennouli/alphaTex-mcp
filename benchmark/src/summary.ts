/** Turns judged trials into the figures of the report. */
import { type Interval, type Pair, pairedInterval } from './bootstrap.ts';
import type { Judgement } from './judge.ts';
import { type Arm, arms, type TrialKey } from './plan.ts';
import type { ToolCall, Usage } from './stream.ts';

export interface JudgedTrial {
  readonly key: TrialKey;
  readonly usage: Usage;
  readonly calls: readonly ToolCall[];
  readonly judgement: Judgement;
}

/** How often a rule was broken. */
export interface RuleCount {
  readonly id: string;
  /** Scores that broke it at least once. */
  readonly scores: number;
  /** The errors of this rule that the reports list: at most 25 problems for each score. */
  readonly errors: number;
}

/** One model in one arm. Every figure that is not a count is a mean over its trials. */
export interface Cell {
  readonly model: string;
  readonly arm: Arm;
  readonly trials: number;
  /** The primary score: valid by the full rules and on task. */
  readonly passed: number;
  readonly valid: number;
  readonly validByAlphaTab: number;
  /** Over the scores that alphaTab reads, because after an error not every warning is found. Null without one. */
  readonly warnings: number | null;
  readonly turns: number;
  /** Calls per trial, by tool. */
  readonly calls: Readonly<Record<string, number>>;
  readonly tokens: Usage['tokens'];
  readonly costUsd: number;
  readonly seconds: number;
  readonly rules: readonly RuleCount[];
}

/**
 * incomplete: a prompt lacks a trial in one of the arms, so nothing is concluded.
 * no-room: the baseline already reaches the target. met and not-met: the success rule of the design.
 */
export type Verdict = 'incomplete' | 'no-room' | 'met' | 'not-met';

export interface Comparison {
  readonly model: string;
  /** Prompts with a trial in both arms. */
  readonly prompts: number;
  readonly interval: Interval | null;
  readonly verdict: Verdict;
}

export interface Summary {
  readonly cells: readonly Cell[];
  readonly comparisons: readonly Comparison[];
}

/** The share of passed scores that the server arm has to reach. */
export const TARGET = 0.9;

function mean(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function share<Item>(items: readonly Item[], holds: (item: Item) => boolean): number {
  return mean(items.map((item) => (holds(item) ? 1 : 0)));
}

function distinct<Value>(values: readonly Value[]): Value[] {
  return [...new Set(values)];
}

/** The broken rules of some scores, the most frequent first. */
export function rulesOf(judgements: readonly Judgement[]): RuleCount[] {
  const broken = judgements.map(({ errors }) => errors.map(({ id }) => id));
  const counts = distinct(broken.flat()).map((id) => ({
    id,
    scores: broken.filter((ids) => ids.includes(id)).length,
    errors: broken.flat().filter((one) => one === id).length,
  }));
  return counts.sort((a, b) => b.scores - a.scores || b.errors - a.errors || a.id.localeCompare(b.id));
}

function warningsPerScore(judgements: readonly Judgement[]): number | null {
  const read = judgements.filter(({ validByAlphaTab }) => validByAlphaTab);
  return read.length > 0 ? mean(read.map(({ warningCount }) => warningCount)) : null;
}

function cellOf(model: string, arm: Arm, trials: readonly JudgedTrial[]): Cell {
  const judgements = trials.map(({ judgement }) => judgement);
  const usage = (figure: (usage: Usage) => number) => mean(trials.map((trial) => figure(trial.usage)));
  const tools = distinct(trials.flatMap(({ calls }) => calls.map(({ tool }) => tool))).sort();
  return {
    model,
    arm,
    trials: trials.length,
    passed: share(judgements, ({ passed }) => passed),
    valid: share(judgements, ({ valid }) => valid),
    validByAlphaTab: share(judgements, ({ validByAlphaTab }) => validByAlphaTab),
    warnings: warningsPerScore(judgements),
    turns: usage(({ turns }) => turns),
    calls: Object.fromEntries(tools.map((tool) => [tool, mean(trials.map(({ calls }) => calls.filter((call) => call.tool === tool).length))])),
    tokens: {
      input: usage(({ tokens }) => tokens.input),
      cacheWrite: usage(({ tokens }) => tokens.cacheWrite),
      cacheRead: usage(({ tokens }) => tokens.cacheRead),
      output: usage(({ tokens }) => tokens.output),
    },
    costUsd: usage(({ costUsd }) => costUsd),
    seconds: usage(({ seconds }) => seconds),
    rules: rulesOf(judgements),
  };
}

function verdictOf(complete: boolean, baseline: number, server: number, interval: Interval | null): Verdict {
  if (!complete || !interval) return 'incomplete';
  if (baseline >= TARGET) return 'no-room';
  return server >= TARGET && interval.low > 0 ? 'met' : 'not-met';
}

function comparisonOf(model: string, trials: readonly JudgedTrial[], prompts: readonly string[]): Comparison {
  const passed = (arm: Arm, prompt?: string) =>
    trials.filter(({ key }) => key.arm === arm && (prompt === undefined || key.prompt === prompt)).map(({ judgement }) => (judgement.passed ? 1 : 0));
  const pairs = prompts.flatMap((prompt): Pair[] => {
    const [baseline, server] = [passed('baseline', prompt), passed('server', prompt)];
    return baseline.length > 0 && server.length > 0 ? [{ baseline: mean(baseline), server: mean(server) }] : [];
  });
  const interval = pairedInterval(pairs);
  const verdict = verdictOf(pairs.length === prompts.length, mean(passed('baseline')), mean(passed('server')), interval);
  return { model, prompts: pairs.length, interval, verdict };
}

/** @param prompts The ids of all prompts of the benchmark, run or not. */
export function summaryOf(trials: readonly JudgedTrial[], prompts: readonly string[]): Summary {
  const models = distinct(trials.map(({ key }) => key.model)).sort();
  const cells = models.flatMap((model) =>
    arms.flatMap((arm) => {
      const own = trials.filter(({ key }) => key.model === model && key.arm === arm);
      return own.length > 0 ? [cellOf(model, arm, own)] : [];
    }),
  );
  return { cells, comparisons: models.map((model) => comparisonOf(model, trials.filter(({ key }) => key.model === model), prompts)) };
}
