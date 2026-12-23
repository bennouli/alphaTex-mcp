/**
 * Rule 19: music that a tag took for an argument. alphaTab reads the arguments of a tag without
 * parentheses for as long as the next text can be one, so `\section "Verse" C4` makes the note C4
 * the second argument of \section. alphaTab says nothing about it: the note is just gone.
 */
import type { Range } from '../../shapes.js';
import { acceptedDrumNumbers, listedDrumNames } from '../reference/drums.js';
import { signaturesNamed } from '../reference/load.js';
import { offsetsOf } from './positions.js';
import { problem, type Finding } from './problem.js';
import { codeBetween, positionAt, type Source } from './source.js';
import { argumentsOf, isNumber, isString, isWord, tagName, type MetaDataNode, type TextNode, type ValueNode } from './tree.js';
import { shortened } from './words.js';

/** One argument of a tag as the text writes it. */
interface Argument {
  readonly value: ValueNode;
  readonly start: number;
  /** The offset after its last character. alphaTab gives the end of a string one short. */
  readonly end: number;
  /** A parenthesis opens before it that is not the one of the argument list: here a chord may start. */
  readonly afterParenthesis: boolean;
  /** It stands on a later line than the argument before it. */
  readonly onNewLine: boolean;
}

function argumentsIn(meta: MetaDataNode, source: Source): Argument[] {
  let [, previous] = offsetsOf(meta.tag);
  return argumentsOf(meta).map((value) => {
    const [start, stop] = offsetsOf(value);
    const end = stop + (isString(value) ? 1 : 0);
    const afterParenthesis = !meta.arguments?.openParenthesis && codeBetween(source, previous, start).includes('(');
    const onNewLine = source.points.slice(previous, start).includes('\n');
    previous = end;
    return { value, start, end, afterParenthesis, onNewLine };
  });
}

const PITCH = /^[a-g](?:##?|bb?|x|n|d|-)?\d+$/i;

/** A word that stands for a note, a rest, a tie or a dead note: C4, r, -, x or KickHit. */
function isMusicWord(word: string): boolean {
  return PITCH.test(word) || ['r', '-', 'x'].includes(word) || listedDrumNames().has(word.toLowerCase());
}

/** Whether an argument of a tag can only be music, judged by the arguments before it. */
type MusicTest = (argument: Argument, before: readonly Argument[]) => boolean;

function numberIn({ value }: Argument, isMusic: (number: number) => boolean): boolean {
  return isNumber(value) && isMusic(value.value);
}

function wordIn({ value }: Argument, isMusic: (word: string) => boolean): boolean {
  return isWord(value) && isMusic(value.text);
}

/** The first argument in lower case, for tags that take a text first. When something else stands there, alphaTab gives them no arguments at all. */
function firstWord([first]: readonly Argument[]): string {
  return ((first as Argument).value as TextNode).text.toLowerCase();
}

const musicWord: MusicTest = (argument) => wordIn(argument, isMusicWord);
const anyNumber: MusicTest = (argument) => numberIn(argument, () => true);
/** For a list of small whole numbers: 3.3 is a fret on a string, and no list goes up to the numbers of the drums. */
const fretOrDrum: MusicTest = (argument) => numberIn(argument, (number) => !Number.isInteger(number) || acceptedDrumNumbers().has(number));

const tuningModes = ['piano', 'none', 'voice'];

/** A list of pitches is the tuning itself, up to the end of its line. After a mode nothing can follow. */
const afterTuning: MusicTest = (argument, before) => {
  if (tuningModes.includes(firstWord(before))) return musicWord(argument, before) || anyNumber(argument, before);
  return wordIn(argument, (word) => isMusicWord(word) && (argument.onNewLine || !PITCH.test(word)));
};

/** The tags whose further arguments need a closer look than `musicWord`. */
const musicTests: ReadonlyMap<string, MusicTest> = new Map<string, MusicTest>([
  ['tuning', afterTuning],
  ['chord', (argument) => wordIn(argument, (word) => word !== 'x' && isMusicWord(word))],
  ['articulation', (argument, before) => firstWord(before) === 'defaults' && anyNumber(argument, before)],
  // The place of a sync point inside its bar runs from 0 to 1.
  ['sync', (argument, before) => before.length > 2 && numberIn(argument, (number) => number > 1)],
  ['systemslayout', (argument, before) => musicWord(argument, before) || fretOrDrum(argument, before)],
  ['beaming', (argument, before) => musicWord(argument, before) || fretOrDrum(argument, before)],
  ...['defaultstaffdisplay', 'staffdisplay', 'bardisplay'].map((tag) => [tag, (argument, before) => musicWord(argument, before) || anyNumber(argument, before)] as [string, MusicTest]),
]);

/** After \tempo alphaTab reads a note with its duration, such as 3.3.4, as the one number 3.3. */
function isWholeNote({ value, start, end }: Argument, source: Source): boolean {
  return isNumber(value) && /^\d+\.\d+\./.test(source.points.slice(start, end).join(''));
}

/**
 * The first argument that can only be music. The first one of all is not judged by its looks:
 * \section A1 and \clef c4 are written like this.
 */
function firstMusic(meta: MetaDataNode, found: readonly Argument[], source: Source): number {
  if (meta.arguments?.openParenthesis) return -1;
  const isMusic = musicTests.get(tagName(meta)) || musicWord;
  return found.findIndex((argument, index) => isWholeNote(argument, source) || (index > 0 && isMusic(argument, found.slice(0, index))));
}

/** What is left of a note when its first part was taken for an argument: ".4" of C4.4, ".3.4" of 3.3.4. */
const REST_OF_NOTE = /^(?:\.-?\d+)+/;
const REST_WINDOW = 12;

function restOfNote(source: Source, end: number): string {
  return REST_OF_NOTE.exec(source.points.slice(end, end + REST_WINDOW).join(''))?.[0] || '';
}

/** Where the note starts that ends with the last argument: at that argument, or where the chord opens that ends with it. */
function lastNote(meta: MetaDataNode, found: readonly Argument[], end: number): number {
  if (meta.arguments?.openParenthesis) return 0;
  // Behind the last argument only a closing parenthesis can still belong to the list.
  const closesChord = end > endOfLast(found);
  return closesChord ? found.findLastIndex((argument) => argument.afterParenthesis) : found.length - 1;
}

/** The arguments stand in the order of the text. */
function endOfLast(found: readonly Argument[]): number {
  return Math.max(...found.map((argument) => argument.end));
}

function startOf(argument: Argument, meta: MetaDataNode, source: Source): number {
  if (meta.arguments?.openParenthesis) return offsetsOf(meta.arguments.openParenthesis)[0];
  return argument.afterParenthesis ? source.points.lastIndexOf('(', argument.start) : argument.start;
}

function textBetween(source: Source, start: number, end: number): string {
  return source.points.slice(start, end).join('').replace(/\s+/g, ' ');
}

/** For a tag whose own arguments stand before the music. */
function oneMore(tag: string, own: string, taken: string): string {
  return (
    tag + ' takes "' + taken + '" for one more argument, so it is not in the score. A tag without parentheses reads on as long as the next text can be an argument. Write the arguments in parentheses: ' +
    tag + ' (' + own + ') ' + taken + '. If it is meant as an argument, write it in the parentheses too.'
  );
}

/** For a tag that has the music in place of its own argument. */
function insteadOf(tag: string, taken: string): string {
  const forms = signaturesNamed(tag).flatMap((entry) => entry.forms);
  const start = tag + ' takes "' + taken + '" for its argument, so it is not in the score. ';
  if (forms.some((form) => /\(\w+\?/.test(form))) return start + 'A tag that needs no argument is closed with empty parentheses: write ' + tag + ' () ' + taken + '.';
  return start + 'The argument of ' + tag + ' is missing: write it in parentheses before the music. The tag is written ' + forms.join(' or ') + '.';
}

/** Rule 19. At most one finding for each tag: it covers everything the tag took. */
export function swallowedMusic(meta: MetaDataNode, source: Source): Finding[] {
  const found = argumentsIn(meta, source);
  if (!meta.arguments || found.length === 0) return [];
  const end = Math.max(offsetsOf(meta.arguments)[1], endOfLast(found));
  const rest = restOfNote(source, end);
  const music = firstMusic(meta, found, source);
  const index = music === -1 && rest !== '' ? lastNote(meta, found, end) : music;
  const first = found[index];
  if (!first) return [];
  const start = startOf(first, meta, source);
  const position: Range = { start: positionAt(source, start), end: positionAt(source, end + rest.length) };
  const taken = shortened(textBetween(source, start, end + rest.length));
  const tag = '\\' + meta.tag.tag.text;
  const own = found.slice(0, index).map((argument) => textBetween(source, argument.start, argument.end)).join(' ');
  return [problem('note-swallowed', index === 0 ? insteadOf(tag, taken) : oneMore(tag, shortened(own), taken), { position, see: [tag] })];
}
