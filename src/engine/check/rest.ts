/**
 * The rest that fills up a short bar. It is offered only when writing exactly that text after the
 * last beat of the bar makes the bar full and leaves every other bar as it is: a beat takes over
 * the duration and the range tuplet that stand before it, whatever bar they stand in.
 */
import { beatLength, Fraction } from './fraction.js';
import type { BeatNode, NumberNode } from './tree.js';

/** What a rest written right after a beat would take over, and what the text after it would take over from the rest. */
export interface Spot {
  /** The running duration: that of a beat which names none. */
  readonly duration: number;
  /** Whether a tuplet set for a range of notes, such as `:8{tu 3}`, may still run. */
  readonly inTuplet: boolean;
  /** Whether the beat ends with a dot that has no number after it. What is written next would be read as that number. */
  readonly afterDot: boolean;
  /** Whether the next beat of the text names no duration of its own. */
  readonly nextTakesOver: boolean;
}

type Carried = Pick<Spot, 'duration' | 'inTuplet'>;

const atTheStart: Carried = { duration: 4, inTuplet: false };

/**
 * A \voice tag ends a range tuplet too. That is not looked at: it only means that no rest is offered.
 * A ":" without a value is a syntax error, and after one no length is checked, so the value is always there.
 */
function carriedAfter({ durationChange, durationValue }: BeatNode, before: Carried): Carried {
  const { duration, inTuplet } = durationChange
    ? { duration: (durationChange.value as NumberNode).value, inTuplet: durationChange.properties !== undefined }
    : before;
  return { duration: durationValue?.value || duration, inTuplet };
}

/** alphaTab leaves a dot before a tag out of the tree. Only the end of its beat, which lies after the end of every part, still shows it. */
function endsWithDot({ end, durationChange, notes, rest, durationValue, beatMultiplierValue, beatEffects }: BeatNode): boolean {
  const parts = [durationChange, notes, rest, durationValue, beatMultiplierValue, beatEffects];
  return parts.every((part) => !part?.end || !end || part.end.offset < end.offset);
}

function takesOver(beat: BeatNode | undefined): boolean {
  return beat !== undefined && !beat.durationChange?.value && !beat.durationValue;
}

/** The spot after every beat of a text. @param beats All of them, in the order of the text. */
export function spotsAfter(beats: readonly BeatNode[]): ReadonlyMap<BeatNode, Spot> {
  let carried = atTheStart;
  return new Map(
    beats.map((beat, index) => {
      carried = carriedAfter(beat, carried);
      return [beat, { ...carried, afterDot: endsWithDot(beat), nextTakesOver: takesOver(beats[index + 1]) }];
    }),
  );
}

/** The note values alphaTab knows, as parts of a whole note. */
const noteValues = [1, 2, 4, 8, 16, 32, 64, 128, 256];

function lengthOf(duration: number, dots = 0): Fraction {
  return beatLength({ duration, dots, tupletNumerator: -1, tupletDenominator: -1 }) as Fraction;
}

/** A single rest of exactly this length: 1/4 is r.4, and 3/8 is the dotted r.4{d}. */
function singleRest(length: Fraction, durations: readonly number[]): string | undefined {
  const dotted = [0, 1].flatMap((dots) => durations.map((duration) => ({ duration, dots })));
  const found = dotted.find(({ duration, dots }) => lengthOf(duration, dots).compare(length) === 0);
  return found && 'r.' + found.duration + (found.dots > 0 ? '{d}' : '');
}

/** Rests in the running duration, which leave that duration as it is: two missing eighths after an eighth are r*2. */
function restsInDuration(length: Fraction, duration: number): string | undefined {
  const each = lengthOf(duration);
  const count = length.multiply(new Fraction(each.denominator, each.numerator));
  return count.denominator === 1n ? 'r*' + count.numerator : undefined;
}

/** What to write after a bar that lacks this length, as the end of a sentence. Empty when no such rest exists. */
export function restExample(length: Fraction, spot: Spot | undefined): string {
  if (!spot || spot.inTuplet || spot.afterDot) return '';
  const single = singleRest(length, spot.nextTakesOver ? [spot.duration] : noteValues);
  if (single) return ', for example the rest ' + single;
  const several = restsInDuration(length, spot.duration);
  return several ? ', for example the rests ' + several : '';
}
