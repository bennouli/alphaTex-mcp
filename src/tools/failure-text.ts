/**
 * The text of a tool error: the code, what happened with the limit and the measured value, and
 * what to do. A tool error is not a verdict about the score: nothing was checked.
 */
import { ENGINE_HEAP_LIMIT_MB } from '../limits.js';
import type { EngineRequest } from '../engine/protocol.js';
import type { EngineFailure, LimitFailure, ToolFailure } from '../shapes.js';
import { grouped } from '../texts.js';

type LimitCode = LimitFailure['code'];

const measuredTexts: Readonly<Record<LimitCode, (measured: string) => string>> = {
  'input-too-long': (measured) => 'the text has ' + measured + ' characters',
  'too-many-beats': (measured) => 'the *n multipliers add up to ' + measured + ' beats, where a chord counts once for each of its notes and an effect counts too',
  'too-many-bar-cells': (measured) =>
    'the text has ' + measured + ' bar-and-track cells (the bars of its longest track, times the voices of all staves of all tracks)',
};

const limitAdvice: Readonly<Record<LimitCode, string>> = {
  'input-too-long': 'Shorten the score, or validate it in parts.',
  'too-many-beats': 'Use smaller multipliers.',
  'too-many-bar-cells': 'Write fewer bars or fewer tracks, or validate the score in parts.',
};

function limitText({ code, limit, measured }: LimitFailure): string {
  return measuredTexts[code](grouped(measured)) + '; the limit is ' + grouped(limit) + '. ' + limitAdvice[code];
}

function seconds(milliseconds: number): string {
  const count = milliseconds / 1000;
  return count + (count === 1 ? ' second' : ' seconds');
}

/** What the engine was asked to do when it gave no answer. */
export type Task = EngineRequest['kind'];

interface NoAnswer {
  /** What took too long. */
  readonly slow: string;
  /** What happened to the engine. Its memory limit is the usual reason for an engine that dies over a score. */
  readonly gone: string;
  readonly next: string;
}

const noAnswer: Readonly<Record<Task, NoAnswer>> = {
  validate: {
    slow: 'alphaTab did not finish with this score',
    gone: 'the process that runs alphaTab stopped while it worked on this score, most likely at its memory limit of ' + ENGINE_HEAP_LIMIT_MB + ' MB',
    next: 'Shorten or simplify the score and call the tool again.',
  },
  render: {
    slow: 'alphaTab did not finish drawing this score',
    gone: 'the process that runs alphaTab stopped while it drew this score, most likely at its memory limit of ' + ENGINE_HEAP_LIMIT_MB + ' MB',
    next: 'Draw fewer bars or fewer tracks with startBar, barCount and tracks, and call the tool again.',
  },
  reference: {
    slow: 'the reference was not ready',
    gone: 'the process that runs alphaTab stopped while it built the reference',
    next: 'Call alphatex_reference again.',
  },
};

function engineText(failure: EngineFailure, task: Task): string {
  const words = noAnswer[task];
  const what = failure.code === 'timed-out' ? words.slow + ' within ' + seconds(failure.limitMs) : words.gone;
  return what + ', so there is no result. ' + words.next;
}

function said(failure: ToolFailure, task: Task): string {
  if ('message' in failure) return failure.message;
  return 'limit' in failure ? limitText(failure) : engineText(failure, task);
}

/**
 * @param task What the engine was asked to do. It only matters for an engine that gave no answer.
 */
export function failureText(failure: ToolFailure, task: Task = 'validate'): string {
  return failure.code + ': ' + said(failure, task);
}
