/** Judges an answer offline, with the checker of the built server. */
import type * as Check from '../../src/engine/check/check.ts';
import type * as Limits from '../../src/limits.ts';
import type * as Precheck from '../../src/precheck.ts';
import type { ValidationReport } from '../../src/shapes.ts';
import { type Build, moduleOf } from './build.ts';
import { lastFencedBlock } from './extract.ts';
import { type OnTask, offTask, onTask, type ScoreFacts, signaturesOf } from './on-task.ts';
import type { Prompt } from './prompts.ts';

export interface Finding {
  /** The id of a rule, or the code of an exceeded limit. */
  readonly id: string;
  readonly message: string;
}

export interface Judgement {
  /** Whether the answer held a fenced block. */
  readonly found: boolean;
  /** By the full rules of the server. */
  readonly valid: boolean;
  /** By alphaTab alone: it reads the text without an error. */
  readonly validByAlphaTab: boolean;
  /** Null when alphaTab gave no score to look at. */
  readonly onTask: OnTask | null;
  /** Valid by the full rules and on task: the primary score. */
  readonly passed: boolean;
  /** The listed errors. A report lists at most 25 problems, so the counts below can be higher. */
  readonly errors: readonly Finding[];
  /** The ids of the listed warnings. */
  readonly warnings: readonly string[];
  readonly errorCount: number;
  readonly warningCount: number;
  /** The time signatures alphaTab applied. */
  readonly signatures: readonly string[];
}

/** What the checker says about a text, and the parsed score when there is one. */
export interface Checked {
  readonly report: Pick<ValidationReport, 'stage' | 'valid' | 'errorCount' | 'warningCount'> & { readonly errors: readonly Finding[]; readonly warnings: readonly { readonly id: string }[] };
  readonly score: ScoreFacts | null;
}

export interface Checker {
  readonly alphaTab: string;
  check(alphatex: string): Checked;
}

type Score = NonNullable<ReturnType<typeof Check.checkScore>['score']>;

function factsOf(score: Score): ScoreFacts {
  return {
    tracks: score.tracks.length,
    bars: score.masterBars.map((bar) => ({
      signature: bar.timeSignatureNumerator + '/' + bar.timeSignatureDenominator,
      pickup: bar.isAnacrusis,
      freeTime: bar.isFreeTime,
    })),
  };
}

/** The checker of a build, behind the same limits on the raw text as the tool alphatex_validate. */
export async function checkerOf(build: Build): Promise<Checker> {
  const [{ checkScore }, { precheck }, { ALPHATAB_VERSION }] = await Promise.all([
    moduleOf<typeof Check>(build, 'engine/check/check.js'),
    moduleOf<typeof Precheck>(build, 'precheck.js'),
    moduleOf<typeof Limits>(build, 'limits.js'),
  ]);
  return {
    alphaTab: ALPHATAB_VERSION,
    check(alphatex) {
      const limits = precheck(alphatex);
      if (!limits.ok) {
        const { code, limit, measured } = limits.failure;
        return { report: { stage: 'not-read', valid: false, errors: [{ id: code, message: measured + ' is over the limit of ' + limit }], warnings: [], errorCount: 1, warningCount: 0 }, score: null };
      }
      const { report, score } = checkScore(alphatex);
      return { report, score: score && factsOf(score) };
    },
  };
}

const noBlock: Judgement = { found: false, valid: false, validByAlphaTab: false, onTask: null, passed: false, errors: [], warnings: [], errorCount: 0, warningCount: 0, signatures: [] };

/** @param answer The final answer, or null when the model came to none. */
export function judge(answer: string | null, prompt: Prompt, checker: Checker): Judgement {
  const alphatex = lastFencedBlock(answer || '');
  if (alphatex === null) return noBlock;
  const { report, score } = checker.check(alphatex);
  const checks = score && onTask(score, prompt);
  return {
    found: true,
    valid: report.valid,
    validByAlphaTab: report.stage === 'parsed',
    onTask: checks,
    passed: report.valid && checks !== null && offTask(checks).length === 0,
    errors: report.errors.map(({ id, message }) => ({ id, message })),
    warnings: report.warnings.map(({ id }) => id),
    errorCount: report.errorCount,
    warningCount: report.warningCount,
    signatures: score ? signaturesOf(score) : [],
  };
}
