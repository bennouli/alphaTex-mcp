/**
 * The rules about single values: tuplets, frets, tempo, capo, repeat count, instruments, and the
 * notes that a tag took for its arguments.
 * They read the syntax tree alone, so they also work on a text that alphaTab rejected.
 */
import { MAX_FRET, MAX_INSTRUMENT_NUMBER } from '../../limits.js';
import type { OwnId } from '../../shapes.js';
import { instrumentNames, nearestInstruments, normaliseInstrument } from './instruments.js';
import { rangeOf } from './positions.js';
import { problem, type Finding } from './problem.js';
import type { Source } from './source.js';
import { swallowedMusic } from './swallowed.js';
import { shortened } from './words.js';
import {
  argumentsOf,
  beatProperties,
  isNumber,
  isText,
  notesOf,
  propertyName,
  tagName,
  tagProperties,
  type BeatNode,
  type MetaDataNode,
  type NoteNode,
  type PropertyNode,
  type ScoreNode,
  type ValueNode,
} from './tree.js';

/** A rule about the number that is the first argument of a tag or an effect. */
interface NumberRule {
  readonly id: OwnId;
  allows(value: number): boolean;
  /** @param form How the place is written, such as "\tempo". */
  complaint(value: number, form: string): string;
}

const tempo: NumberRule = {
  id: 'tempo-not-positive',
  allows: (value) => value > 0,
  complaint: (value, form) => 'The tempo ' + value + ' in ' + form + ' is not above zero. Write a tempo above zero, such as 120.',
};

const capo: NumberRule = {
  id: 'capo-negative',
  allows: (value) => value >= 0,
  complaint: (value, form) => 'The capo ' + value + ' in ' + form + ' is negative. Write zero for no capo, or the fret the capo sits on.',
};

const repeatCount: NumberRule = {
  id: 'repeat-count-below-1',
  allows: (value) => value >= 1,
  complaint: (value, form) => 'The repeat count ' + value + ' in ' + form + ' is below 1. Write a count of at least 1.',
};

/** alphaTab checks this number itself on \track and \instrument (AT211), but not as an effect. */
const instrumentNumber: NumberRule = {
  id: 'instrument-number-out-of-range',
  allows: (value) => value >= 0 && value <= MAX_INSTRUMENT_NUMBER,
  complaint: (value, form) =>
    'The instrument number ' +
    value +
    ' in ' +
    form +
    ' is outside 0 to ' +
    MAX_INSTRUMENT_NUMBER +
    '. Write a General MIDI program number from 0 to ' +
    MAX_INSTRUMENT_NUMBER +
    ', or an instrument name.',
};

const tagRules: ReadonlyMap<string, NumberRule> = new Map([
  ['tempo', tempo],
  ['capo', capo],
  ['rc', repeatCount],
]);

const effectRules: ReadonlyMap<string, NumberRule> = new Map([
  ['tempo', tempo],
  ['instrument', instrumentNumber],
]);

function numberProblems(rule: NumberRule | undefined, value: ValueNode | undefined, form: string): Finding[] {
  if (!rule || !isNumber(value) || rule.allows(value.value)) return [];
  return [problem(rule.id, rule.complaint(value.value, form), { position: rangeOf(value) })];
}

function isKnownInstrument(name: string, percussionAllowed: boolean): boolean {
  return (percussionAllowed && name.toLowerCase() === 'percussion') || instrumentNames().has(normaliseInstrument(name));
}

/**
 * Rule 17. alphaTab plays a name it does not know as a piano and says nothing.
 * @param percussionAllowed \`percussion\` is a word of its own on \track and \instrument, but not as an effect.
 */
function unknownInstrument(value: ValueNode | undefined, form: string, percussionAllowed: boolean): Finding[] {
  if (!isText(value) || isKnownInstrument(value.text, percussionAllowed)) return [];
  const nearest = nearestInstruments(value.text, instrumentNames());
  const message =
    'Unknown instrument name "' +
    shortened(value.text) +
    '" in ' +
    form +
    '. alphaTab plays an unknown name as a piano, without saying so.' +
    (nearest.length > 0 ? ' Nearest valid names: ' + nearest.join(', ') + '.' : '') +
    ' For a drum kit write percussion, which works on \\track and \\instrument but not as a beat effect.';
  return [problem('instrument-unknown', message, { position: rangeOf(value) })];
}

function trackProblems(meta: MetaDataNode): Finding[] {
  return tagProperties(meta)
    .filter((property) => propertyName(property) === 'instrument')
    .flatMap((property) => unknownInstrument(argumentsOf(property)[0], '\\track { instrument }', true));
}

function tagProblems(meta: MetaDataNode): Finding[] {
  const tag = tagName(meta);
  const [first] = argumentsOf(meta);
  if (tag === 'track') return trackProblems(meta);
  if (tag === 'instrument') return unknownInstrument(first, '\\instrument', true);
  return numberProblems(tagRules.get(tag), first, '\\' + tag);
}

/** Rule 9. The one-value form with a bad value is alphaTab's AT209 already. Values that are no finite number are found when the bar is measured. */
function tupletProblems(property: PropertyNode): Finding[] {
  const [numerator, denominator] = argumentsOf(property);
  if (!isNumber(numerator) || !isNumber(denominator)) return [];
  if (numerator.value > 0 && denominator.value > 0) return [];
  const written = '{tu (' + numerator.value + ' ' + denominator.value + ')}';
  return [
    problem('tuplet-invalid', 'The tuplet ' + written + ' has a value of zero or less. Both values must be greater than zero, such as {tu (3 2)} for a triplet.', {
      position: rangeOf(property),
    }),
  ];
}

function effectProblems(property: PropertyNode): Finding[] {
  const name = propertyName(property);
  if (name === 'tu') return tupletProblems(property);
  const [first] = argumentsOf(property);
  const form = 'the beat effect {' + name + '}';
  return [...numberProblems(effectRules.get(name), first, form), ...(name === 'instrument' ? unknownInstrument(first, form, false) : [])];
}

/** Rules 16 and 18. Only a fretted note has a fret: a number with a string after it. */
function fretProblems(note: NoteNode): Finding[] {
  if (!isNumber(note.noteValue) || !note.noteString) return [];
  const fret = note.noteValue.value;
  const string = note.noteString.value;
  const position = rangeOf(note);
  if (fret < 0) {
    const message =
      'Negative fret ' + fret + ' on string ' + string + '. A leading "-" is read as part of the number, not as a tie: write a fret of zero or more, or "-.' + string + '" for a tied note.';
    return [problem('fret-negative', message, { position })];
  }
  if (fret <= MAX_FRET) return [];
  return [problem('fret-above-30', 'Fret ' + fret + ' on string ' + string + ' is above ' + MAX_FRET + '. Few instruments have such a fret: check the number.', { position })];
}

function beatProblems(beat: BeatNode): Finding[] {
  return [...beatProperties(beat).flatMap(effectProblems), ...notesOf(beat).flatMap(fretProblems)];
}

/** Every problem of a single value, in the order of the text. */
export function valueProblems(tree: ScoreNode, source: Source): Finding[] {
  return tree.bars.flatMap((bar) => [...bar.metaData.flatMap((meta) => [...tagProblems(meta), ...swallowedMusic(meta, source)]), ...bar.beats.flatMap(beatProblems)]);
}
