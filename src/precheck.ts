/**
 * The limits on the raw text. They run in the server before alphaTab sees anything, because some
 * texts make alphaTab use up all memory. Counting too much is intended: it errs on the safe side.
 */
import { barCells } from './bar-cells.js';
import { codeText } from './lexing.js';
import { MAX_BAR_CELLS, MAX_BEATS, MAX_TEXT_LENGTH } from './limits.js';
import type { LimitFailure } from './shapes.js';

export type Precheck = { readonly ok: true } | { readonly ok: false; readonly failure: LimitFailure };

/**
 * The parts of a text that decide how much a multiplier repeats: a multiplier, a bracket, a bar
 * line, a number after a dot, and a value, which is a note, an effect or an argument. The number
 * after a dot is the string or the duration of the note before it, so it is no value of its own.
 */
const parts = /\* ?(?<times>-?\d+)|[(){}|]|\. ?[^ .:(){}|*@"'\\]+|(?<value>[^ .:(){}|*@"'\\]+|["'])/g;

/** The beat that is being read: how many brackets are open in it, and how many values it holds so far. */
interface Beat {
  readonly depth: number;
  readonly values: number;
}

const noBeat: Beat = { depth: 0, values: 0 };

const bracketSteps: ReadonlyMap<string, number> = new Map([['(', 1], ['{', 1], [')', -1], ['}', -1]]);

/** Outside all brackets a value is a new beat. Inside, it is one more note of a chord or a part of an effect. */
function withValue({ depth, values }: Beat): Beat {
  return { depth, values: depth === 0 ? 1 : values + 1 };
}

/** Outside all brackets a parenthesis opens a chord, and with it a new beat. Braces belong to the beat before them. */
function withMark({ depth, values }: Beat, mark: string): Beat {
  // No bracket goes on past a bar line. One that the text forgot to close must not gather the notes of all later bars.
  if (mark === '|') return noBeat;
  return { depth: depth + (bracketSteps.get(mark) || 0), values: depth === 0 && mark === '(' ? 0 : values };
}

/**
 * How many beats the `*n` of a text add up to, where a chord counts once for each of its notes and
 * an effect counts too: alphaTab copies all of that n times. A beat can carry two multipliers, one
 * before and one after its effects. alphaTab takes the second, and here both count.
 */
export function repeatedBeats(text: string): number {
  let beats = 0;
  let beat = noBeat;
  for (const { 0: part, groups } of codeText(text).matchAll(parts)) {
    // A repeated beat has at least one note or rest, whatever the count made of it.
    if (groups?.['times'] !== undefined) beats += Math.max(0, Number(groups['times'])) * Math.max(1, beat.values);
    else beat = groups?.['value'] === undefined ? withMark(beat, part) : withValue(beat);
  }
  return beats;
}

const limits: readonly { code: LimitFailure['code']; limit: number; measure: (text: string) => number }[] = [
  { code: 'input-too-long', limit: MAX_TEXT_LENGTH, measure: (text) => text.length },
  { code: 'too-many-beats', limit: MAX_BEATS, measure: repeatedBeats },
  { code: 'too-many-bar-cells', limit: MAX_BAR_CELLS, measure: barCells },
];

/** Applies the limits in order and names the first one the text exceeds, with the measured value. */
export function precheck(text: string): Precheck {
  for (const { code, limit, measure } of limits) {
    const measured = measure(text);
    if (measured > limit) return { ok: false, failure: { code, limit, measured } };
  }
  return { ok: true };
}
