/**
 * The rules about how long a voice is in its bar: bar lengths, pickup bars, grace-only voices.
 * Lengths are exact fractions of a whole note. alphaTab's own tick totals round tuplets, shift
 * with grace notes and hide a short voice.
 */
import * as alphaTab from '@coderline/alphatab';
import type { Range, Where } from '../../shapes.js';
import { writtenBeats } from './beats.js';
import { beatLength, Fraction } from './fraction.js';
import { groupBy, type Group } from './group.js';
import { lineAndColumn, rangeOf } from './positions.js';
import { problem, type Finding, type Place } from './problem.js';
import { restExample, spotsAfter, type Spot } from './rest.js';
import { tagName, type BarNode, type BeatNode } from './tree.js';
import type { PlacedBar, Walk } from './walk.js';
import { andList, shortened } from './words.js';

type Score = alphaTab.model.Score;
type MasterBar = alphaTab.model.MasterBar;
type Voice = alphaTab.model.Voice;
type Beat = alphaTab.model.Beat;

const { GraceType } = alphaTab.model;

/** One voice of one bar that holds at least one note or rest. A voice with nothing in it is fine and is not looked at. */
interface Sounding {
  readonly score: Score;
  readonly voice: Voice;
  /** Its beats without the placeholders alphaTab adds. */
  readonly beats: readonly Beat[];
  /** The beats that have a length: grace notes have none. */
  readonly counted: readonly Beat[];
  /** The bar nodes of the text that write into this voice of this bar. Empty when text and score could not be matched. */
  readonly nodes: readonly PlacedBar[];
}

/** A voice whose length could be measured, in a bar that has a length. */
interface Measured extends Sounding {
  readonly length: Fraction;
  /** A single whole rest fills its bar in any time signature. This is alphaTab's own test. */
  readonly fullBarRest: boolean;
}

function keyOf(track: number, staff: number, bar: number, voice: number): string {
  return [track, staff, bar, voice].join('/');
}

function soundingOf(score: Score, voice: Voice, nodes: ReadonlyMap<string, readonly PlacedBar[]>): Sounding[] {
  const beats = writtenBeats(voice);
  if (beats.length === 0) return [];
  const { bar } = voice;
  const counted = beats.filter((beat) => beat.graceType === GraceType.None);
  return [{ score, voice, beats, counted, nodes: nodes.get(keyOf(bar.staff.track.index, bar.staff.index, bar.index, voice.index)) || [] }];
}

function soundingVoices(score: Score, places: Walk): Sounding[] {
  const nodes = groupBy(places.bars, (placed) => keyOf(placed.track, placed.staff, placed.bar, placed.voice));
  return score.tracks.flatMap((track) =>
    track.staves.flatMap((staff) => staff.bars.flatMap((bar) => bar.voices.flatMap((voice) => soundingOf(score, voice, nodes)))),
  );
}

function masterBarOf(sounding: Sounding): MasterBar {
  return sounding.voice.bar.masterBar;
}

function whereOf({ voice }: Sounding): Required<Where> {
  const { bar } = voice;
  return { track: bar.staff.track.index + 1, staff: bar.staff.index + 1, bar: bar.index + 1, voice: voice.index + 1 };
}

/** The beats of the voice in its bar as the text writes them. */
function beatNodes({ nodes }: Sounding): BeatNode[] {
  return nodes.flatMap((placed) => placed.node.beats);
}

/** From the first to the last beat of the voice in its bar, without the tags before and the bar line after. */
function rangeOfVoice(sounding: Sounding): Range | undefined {
  const beats = beatNodes(sounding);
  const [first] = beats;
  return first && rangeOf(first, beats.at(-1));
}

function placeOf(sounding: Sounding): Place {
  return { where: whereOf(sounding), position: rangeOfVoice(sounding) };
}

/** Null when a beat has a tuplet that makes its length meaningless. */
function lengthOf(beats: readonly Beat[]): Fraction | null {
  let sum: Fraction | null = new Fraction(0);
  for (const beat of beats) {
    const length = beatLength(beat);
    sum = sum && length && sum.add(length);
  }
  return sum;
}

/** Rule 6: a free-time bar gets no length check, and its voices are not compared. */
function measure(sounding: Sounding): Measured[] {
  if (sounding.counted.length === 0 || masterBarOf(sounding).isFreeTime) return [];
  const length = lengthOf(sounding.counted);
  if (!length) return [];
  const fullBarRest = sounding.beats.length === 1 && sounding.beats.every((beat) => beat.isFullBarRest);
  return [{ ...sounding, length, fullBarRest }];
}

/** Rule 8, also in a free-time bar: a grace note needs a main note in any metre. */
function graceOnly(sounding: Sounding): Finding[] {
  if (sounding.counted.length > 0) return [];
  const message = 'This voice holds only grace notes in this bar. A grace note needs a main note after it in the same voice and bar: add that note, or remove the grace note.';
  return [problem('grace-only-voice', message, placeOf(sounding))];
}

/**
 * Rule 9, for what the syntax tree cannot show: a tuplet value of several hundred digits is no
 * finite number. Zero and negative values are reported from the tree, with their own position.
 */
function notFinite(sounding: Sounding): Finding[] {
  if (masterBarOf(sounding).isFreeTime) return [];
  const unmeasured = sounding.counted.find((beat) => !beatLength(beat));
  if (!unmeasured || !(unmeasured.tupletNumerator > 0 && unmeasured.tupletDenominator > 0)) return [];
  const values = unmeasured.tupletNumerator + ' ' + unmeasured.tupletDenominator;
  const message = 'A tuplet in this bar has values that are not finite numbers (' + values + '), so the bar cannot be measured. Write values such as {tu (3 2)}.';
  return [problem('tuplet-invalid', message, placeOf(sounding))];
}

const sectionTags = ['track', 'staff', 'voice'];

function startsSection(node: BarNode): boolean {
  return node.metaData.some((meta) => sectionTags.includes(tagName(meta)));
}

/**
 * Whether alphaTab made two bars of what was written as one: no bar line in between, and the next bar.
 * Without a track, staff or voice tag the second one is in the same voice as the first.
 */
function continues(first: PlacedBar | undefined, second: PlacedBar | undefined): second is PlacedBar {
  if (!first || !second || first.node.pipe) return false;
  return second.bar === first.bar + 1 && !startsSection(second.node);
}

/** A place where alphaTab cut what was written as one bar, as sentences. The repair has no full stop yet. */
interface Cut {
  readonly cause: string;
  readonly repair: string;
  /** Everything that was written as this one bar, in the order of the text. */
  readonly parts: readonly PlacedBar[];
}

/** Says what cut a bar in two. The second half starts with the tag that did it, or else with a stray dot. */
function cutBefore(second: BarNode): Omit<Cut, 'parts'> {
  const [tag] = second.metaData;
  if (tag && tag.start && second.start && tag.start.offset === second.start.offset) {
    const names = new Set(second.metaData.map((meta) => '\\' + meta.tag.tag.text));
    return {
      cause: ' alphaTab cut the bar in two at \\' + tag.tag.tag.text + lineAndColumn(tag.start) + ': a tag in the middle of a bar starts a new bar.',
      repair: ' Move ' + andList([...names]) + ' to the start of the bar',
    };
  }
  return { cause: ' alphaTab cut the bar in two at the "."' + lineAndColumn(second.start) + ': a dot that stands alone starts a new bar.', repair: ' Remove the dot' };
}

function partsAround(index: number, all: readonly PlacedBar[]): readonly PlacedBar[] {
  let from = index;
  let to = index;
  while (continues(all[from - 1], all[from])) from--;
  while (continues(all[to], all[to + 1])) to++;
  return all.slice(from, to + 1);
}

/** Rule 10: the cut next to this voice when it is one part of a bar that alphaTab split. */
function cutOf(nodes: readonly PlacedBar[], all: readonly PlacedBar[]): Cut | undefined {
  const first = nodes[0];
  const last = nodes.at(-1);
  if (!first || !last) return undefined;
  const next = all[last.treeIndex + 1];
  const second = continues(last, next) ? next : first;
  if (second === first && !continues(all[first.treeIndex - 1], first)) return undefined;
  return { ...cutBefore(second.node), parts: partsAround(second.treeIndex, all) };
}

/** What the advice about a short bar looks at beyond the bar itself. */
interface Surroundings {
  readonly bars: readonly PlacedBar[];
  readonly spots: ReadonlyMap<BeatNode, Spot>;
  /** Every voice whose length counts, in the order of the score. */
  readonly judged: readonly Measured[];
}

/** What a length is compared with, and how it is written: over the denominator of the time signature. */
interface Signature {
  readonly length: Fraction;
  readonly text: string;
  readonly denominator: number;
}

function signatureOf(masterBar: MasterBar): Signature {
  const { timeSignatureNumerator: numerator, timeSignatureDenominator: denominator } = masterBar;
  return { length: new Fraction(numerator, denominator), text: numerator + '/' + denominator, denominator };
}

/**
 * A length as a message writes it: over the denominator of the time signature. Many different
 * tuplets in one bar give a fraction of hundreds of digits, which no reader can use, so it is cut.
 */
function written(length: Fraction, denominator: number): string {
  return shortened(length.over(denominator));
}

function addsUpTo(measured: Measured, signature: Signature): string {
  return 'The notes and rests add up to ' + written(measured.length, signature.denominator) + ', but the bar is ' + signature.text + '.';
}

function tooLong(measured: Measured, signature: Signature): Finding {
  const excess = written(measured.length.subtract(signature.length), signature.denominator);
  return problem('bar-too-long', addsUpTo(measured, signature) + ' Remove ' + excess + '.', placeOf(measured));
}

/** All voices of a pickup bar must be equally long, so \\ac only helps when no other voice of the bar has another length. */
function mayBePickup({ voice, score, length }: Measured, { judged }: Surroundings): boolean {
  const { index } = voice.bar;
  if (index > 0 && index < score.masterBars.length - 1) return false;
  return judged.every((other) => other.voice.bar.index !== index || other.length.compare(length) === 0);
}

/** Advice for a short voice that fits a more special case than "add something". Each names its reference topic. */
function shortAdvice(measured: Measured, surroundings: Surroundings): { readonly text: string; readonly see: string }[] {
  const { voice } = measured;
  const secondVoice =
    voice.index > 0 ? [{ text: ' Voice ' + (voice.index + 1) + ' must fill its bar as well: fill it up with rests, or remove it from this bar.', see: '\\voice' }] : [];
  const pickup = mayBePickup(measured, surroundings) ? [{ text: ' If this bar is meant as a pickup, write \\ac at its start.', see: '\\ac' }] : [];
  return [...secondVoice, ...pickup];
}

function additionFor(measured: Measured, signature: Signature, { spots }: Surroundings): string {
  const missing = signature.length.subtract(measured.length);
  const last = beatNodes(measured).at(-1);
  return ' Add ' + written(missing, signature.denominator) + restExample(missing, last && spots.get(last)) + '.';
}

/**
 * What to do about a cut. The parts are only meant as one bar when they fit into one: then the cut
 * is undone. Otherwise each part is a bar of its own, and the short one has to be filled.
 */
function cutAdvice({ repair, parts }: Cut, { judged }: Surroundings): string | undefined {
  const voices = judged.filter((measured) => measured.nodes.some((placed) => parts.includes(placed)));
  // One of the parts is the short voice itself. The time signature of the last part stands at the start of the bar once its tag is moved there.
  const signature = signatureOf(masterBarOf(voices.at(-1) as Measured));
  const together = voices.reduce((sum, voice) => sum.add(voice.length), new Fraction(0));
  const order = together.compare(signature.length);
  if (order > 0) return undefined;
  return repair + (order < 0 ? ' and add ' + written(signature.length.subtract(together), signature.denominator) : '') + '.';
}

function tooShort(measured: Measured, signature: Signature, surroundings: Surroundings): Finding {
  const start = addsUpTo(measured, signature);
  const cut = cutOf(measured.nodes, surroundings.bars);
  if (cut) {
    const advice = cutAdvice(cut, surroundings) || additionFor(measured, signature, surroundings);
    return problem('bar-too-short', start + cut.cause + advice, { ...placeOf(measured), see: ['basics'] });
  }
  const advice = shortAdvice(measured, surroundings);
  const message = start + additionFor(measured, signature, surroundings) + advice.map((item) => item.text).join('');
  return problem('bar-too-short', message, { ...placeOf(measured), see: ['durations', ...advice.map((item) => item.see)] });
}

/** Whether a rule about lengths applies to this voice at all. Rule 7: a full-bar rest fills any bar. Rule 15: some bars cannot be judged. */
function isJudged(measured: Measured, unchecked: ReadonlySet<number>): boolean {
  return !measured.fullBarRest && !unchecked.has(masterBarOf(measured).index);
}

/** Rules 1, 3, 4 and 10: a voice that has a note or rest must add up exactly to the time signature. */
function barLength(measured: Measured, surroundings: Surroundings): Finding[] {
  const signature = signatureOf(masterBarOf(measured));
  const order = measured.length.compare(signature.length);
  if (order === 0) return [];
  return [order > 0 ? tooLong(measured, signature) : tooShort(measured, signature, surroundings)];
}

/** Rule 5: a pickup bar may be as long as the signature or shorter. */
function pickupTooLong(measured: Measured): Finding[] {
  const signature = signatureOf(masterBarOf(measured));
  if (measured.length.compare(signature.length) <= 0) return [];
  const excess = written(measured.length.subtract(signature.length), signature.denominator);
  const message =
    'The notes and rests of this pickup bar (\\ac) add up to ' +
    written(measured.length, signature.denominator) +
    ', more than the time signature ' +
    signature.text +
    '. A pickup bar is at most as long as the time signature: remove ' +
    excess +
    '.';
  return [problem('pickup-too-long', message, placeOf(measured))];
}

function lengthWithVoice(measured: Measured): string {
  const { track, staff, voice } = whereOf(measured);
  const length = written(measured.length, masterBarOf(measured).timeSignatureDenominator);
  return length + ' (track ' + track + ', staff ' + staff + ', voice ' + voice + ')';
}

/** Rule 5b: all voices with notes in a pickup bar, in every track, must be equally long. */
function pickupVoicesDiffer(voices: Group<Measured>): Finding[] {
  const [first] = voices;
  const other = voices.find((voice) => voice.length.compare(first.length) !== 0);
  if (!other) return [];
  const message =
    'Pickup bar ' +
    (masterBarOf(first).index + 1) +
    ': all voices that play in a pickup bar must be equally long, but they are ' +
    andList(voices.map(lengthWithVoice)) +
    '. Make them the same length; a voice that only rests can hold a single whole rest (r.1).';
  return [problem('pickup-voices-differ', message, placeOf(other))];
}

/** Rule 5a: a pickup bar that is neither the first nor the last bar. It is allowed, so this is a warning. */
function midScorePickup(masterBar: MasterBar, places: Walk): Finding {
  const tag = places.tags.find((placed) => placed.kind === 'bar' && placed.tag === 'ac' && placed.bar === masterBar.index);
  const number = masterBar.index + 1;
  const message = 'Bar ' + number + ' is marked as a pickup bar (\\ac), but it is neither the first nor the last bar. Remove \\ac, and fill the bar if it is short, unless a short bar is meant here.';
  return problem('pickup-mid-score', message, { where: { bar: number }, position: tag && rangeOf(tag.meta) });
}

/**
 * @param places The walk of the syntax tree, for positions and split bars. An empty walk gives problems without positions.
 * @param unchecked Rule 15: the bars whose lengths cannot be judged, by bar number from 0.
 */
export function lengthProblems(score: Score, places: Walk, unchecked: ReadonlySet<number>): Finding[] {
  const voices = soundingVoices(score, places);
  const judged = voices.flatMap(measure).filter((measured) => isJudged(measured, unchecked));
  const inPickups = judged.filter((measured) => masterBarOf(measured).isAnacrusis);
  const lastBar = score.masterBars.length - 1;
  const surroundings = { judged, bars: places.bars, spots: spotsAfter(places.bars.flatMap((placed) => placed.node.beats)) };
  return [
    ...voices.flatMap(graceOnly),
    ...voices.flatMap(notFinite),
    ...judged.filter((measured) => !masterBarOf(measured).isAnacrusis).flatMap((measured) => barLength(measured, surroundings)),
    ...inPickups.flatMap(pickupTooLong),
    ...[...groupBy(inPickups, (measured) => masterBarOf(measured).index).values()].flatMap(pickupVoicesDiffer),
    ...score.masterBars.filter((bar) => bar.isAnacrusis && bar.index > 0 && bar.index < lastBar).map((bar) => midScorePickup(bar, places)),
  ];
}
