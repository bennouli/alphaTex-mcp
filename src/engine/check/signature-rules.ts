/** Time signatures: what is written where (from the walk), and the rules about it. */
import type * as alphaTab from '@coderline/alphatab';
import type { Range } from '../../shapes.js';
import { groupBy, runsOf, type Group } from './group.js';
import { lineAndColumn, rangeOf } from './positions.js';
import { problem, type Finding } from './problem.js';
import { argumentsOf, isNumber, isText, type MetaDataNode } from './tree.js';
import type { PlacedBar, PlacedTag, Walk } from './walk.js';
import { barRange, capitalised } from './words.js';

/** One `\ts` tag that could be read, with the bar alphaTab puts it in. Numbers count from 0. */
export interface WrittenSignature {
  readonly track: number;
  readonly staff: number;
  readonly bar: number;
  readonly numerator: number;
  readonly denominator: number;
  /** As a fraction, such as "3/4". */
  readonly text: string;
  readonly position: Range | undefined;
}

export interface WrittenSignatures {
  readonly signatures: readonly WrittenSignature[];
  /** Bars that hold a `\ts` which could not be read. alphaTab reports those itself. */
  readonly unreadBars: ReadonlySet<number>;
}

/** The two numbers of a `\ts`, cut to whole numbers as alphaTab cuts them. `common` is 4/4. */
function numbersOf(meta: MetaDataNode): [number, number] | undefined {
  const [first, second] = argumentsOf(meta);
  if (isNumber(first) && isNumber(second)) return [Math.trunc(first.value), Math.trunc(second.value)];
  return isText(first) && first.text.toLowerCase() === 'common' ? [4, 4] : undefined;
}

function read(tag: PlacedTag, bar: number): WrittenSignature | undefined {
  const numbers = numbersOf(tag.meta);
  if (!numbers) return undefined;
  const [numerator, denominator] = numbers;
  if (!(numerator > 0 && denominator > 0)) return undefined;
  return { track: tag.track, staff: tag.staff, bar, numerator, denominator, text: `${numerator}/${denominator}`, position: rangeOf(tag.meta) };
}

/** Every written time signature, in the order of the text. */
export function writtenSignatures(walk: Walk): WrittenSignatures {
  const signatures: WrittenSignature[] = [];
  const unreadBars = new Set<number>();
  for (const tag of walk.tags) {
    if (tag.tag !== 'ts' || tag.bar === null) continue;
    const signature = read(tag, tag.bar);
    if (signature) signatures.push(signature);
    else unreadBars.add(tag.bar);
  }
  return { signatures, unreadBars };
}

/** What rule 13 found. */
export interface Conflicts {
  readonly problems: Finding[];
  /** The signatures written for each bar, by bar number from 0. */
  readonly byBar: ReadonlyMap<number, Group<WrittenSignature>>;
  /** The bars with two different signatures. */
  readonly bars: ReadonlySet<number>;
}

function differs(one: WrittenSignature, other: WrittenSignature): boolean {
  return one.numerator !== other.numerator || one.denominator !== other.denominator;
}

/** "track 2, staff 2". The staff is named when it is not the first. */
function sectionOf({ track, staff }: WrittenSignature): string {
  return 'track ' + (track + 1) + (staff > 0 ? ', staff ' + (staff + 1) : '');
}

/** "3/4 in track 2, staff 2 (line 4, column 1)". */
function written(signature: WrittenSignature): string {
  return signature.text + ' in ' + sectionOf(signature) + lineAndColumn(signature.position?.start);
}

/** The first signature of a bar that differs from the first one written for it. */
function conflictIn(signatures: Group<WrittenSignature>): WrittenSignature[] {
  const [first] = signatures;
  const other = signatures.find((signature) => differs(signature, first));
  return other ? [other] : [];
}

function conflictProblem(first: WrittenSignature, other: WrittenSignature): Finding {
  const bar = other.bar + 1;
  const message =
    'Bar ' +
    bar +
    ' has two different time signatures: ' +
    written(first) +
    ' and ' +
    written(other) +
    '. All tracks share one time signature per bar: write it once, where the bar is written first, or write the same one everywhere. From bar ' +
    bar +
    ' on, bar lengths are not checked until a time signature is written again without conflict.';
  return problem('ts-conflict', message, { where: { track: other.track + 1, staff: other.staff + 1, bar }, position: other.position });
}

/** Rule 13: two different time signatures written for the same bar. Signatures belong to the score, not to a track. */
export function signatureConflicts(signatures: WrittenSignatures): Conflicts {
  const byBar = groupBy(signatures.signatures, (signature) => signature.bar);
  const found = [...byBar.values()].flatMap((group) => conflictIn(group).map((other) => ({ first: group[0], other })));
  return {
    problems: found.map(({ first, other }) => conflictProblem(first, other)),
    byBar,
    bars: new Set(found.map(({ other }) => other.bar)),
  };
}

/** What rule 14 found. */
export interface Applied {
  readonly problems: Finding[];
  /** Rule 15: the bars whose lengths cannot be judged, by bar number from 0. */
  readonly unchecked: ReadonlySet<number>;
}

/** What the text says a bar's signature is: the last one written, a conflict, or nothing written yet. */
type Expected = WrittenSignature | 'conflict' | undefined;

/** A bar that should have a written signature and has another. */
interface Lost {
  readonly bar: number;
  readonly written: WrittenSignature;
  readonly applied: string;
}

/** A signature carries on until the next bar that writes one. After a conflict nothing is expected until then. */
function expectedSignatures(conflicts: Conflicts, bars: number): Expected[] {
  let current: Expected;
  return Array.from({ length: bars }, (_, bar) => {
    const here = conflicts.byBar.get(bar);
    if (here) current = conflicts.bars.has(bar) ? 'conflict' : here[0];
    return current;
  });
}

function lostIn(expected: Expected, masterBar: alphaTab.model.MasterBar): Lost[] {
  if (expected === undefined || expected === 'conflict') return [];
  const applied = masterBar.timeSignatureNumerator + '/' + masterBar.timeSignatureDenominator;
  return applied === expected.text ? [] : [{ bar: masterBar.index, written: expected, applied }];
}

/**
 * Where a signature has to stand so that it carries on: in the section of the text that creates its
 * bar. No later bar exists there yet, because every earlier section ends before this bar.
 * @param bars The bar nodes of the text, in its order.
 */
function rightPlace(signature: WrittenSignature, bars: readonly PlacedBar[]): string {
  // The signature itself stands in one of these bars, so there is a first one.
  const { node, track, staff, voice } = bars.find((placed) => placed.bar === signature.bar) as PlacedBar;
  const section = 'track ' + (track + 1) + ', staff ' + (staff + 1) + (voice > 0 ? ', voice ' + (voice + 1) : '');
  const music = node.beats[0] || node.pipe;
  const tag = '\\ts (' + signature.numerator + ' ' + signature.denominator + ')';
  return 'Write ' + tag + ' where bar ' + (signature.bar + 1) + ' is written first: in ' + section + lineAndColumn(music?.start) + '.';
}

function notApplied(run: Group<Lost>, places: readonly PlacedBar[]): Finding {
  const [{ bar, written: source, applied }] = run;
  const bars = barRange(bar + 1, bar + run.length);
  const message =
    capitalised(bars) +
    ': the time signature ' +
    source.text +
    ', written in ' +
    sectionOf(source) +
    ', bar ' +
    (source.bar + 1) +
    lineAndColumn(source.position?.start) +
    ', is not applied there: alphaTab keeps ' +
    applied +
    '. A time signature only carries on into bars that do not exist yet when it is read, and an earlier track, staff or voice had already created these bars. ' +
    rightPlace(source, places) +
    ' Bar lengths are not checked in ' +
    bars +
    '.';
  return problem('ts-not-applied', message, { where: { track: source.track + 1, staff: source.staff + 1, bar: bar + 1 }, position: source.position });
}

/**
 * Rule 14: a written time signature that alphaTab does not apply. A track that writes no signature
 * never conflicts, so before the first written signature nothing is expected.
 * @param places The bar nodes of the text, in its order.
 */
export function signaturesNotApplied(conflicts: Conflicts, masterBars: readonly alphaTab.model.MasterBar[], places: readonly PlacedBar[]): Applied {
  const expected = expectedSignatures(conflicts, masterBars.length);
  const lost = masterBars.flatMap((masterBar) => lostIn(expected[masterBar.index], masterBar));
  const inConflict = expected.flatMap((signature, bar) => (signature === 'conflict' ? [bar] : []));
  // A signature that is written again is applied in its own bar, so a run never mixes two written signatures.
  const runs = runsOf(lost, (item) => item.bar);
  return { problems: runs.map((run) => notApplied(run, places)), unchecked: new Set([...inConflict, ...lost.map((item) => item.bar)]) };
}
