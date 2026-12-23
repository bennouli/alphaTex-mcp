/**
 * alphaTab's messages as a model can use them. Where a message misleads, ours replaces it and
 * alphaTab's own text moves to `original`. The rows are tried in order and the first that fits
 * wins. A text of alphaTab that no row replaces is freed of token names, of character codes and
 * of lists that grow without end. Everything here is a pure function of a finding and the text.
 */
import { MAX_LIST_ENTRIES, MAX_MESSAGE_LENGTH, MAX_ORIGINAL_LENGTH } from '../../limits.js';
import { listedDrumNames, nearestDrumNames } from '../reference/drums.js';
import { signaturesNamed } from '../reference/load.js';
import type { Finding } from './problem.js';
import { bracketAt, bracketPair, codeBetween, enclosing, positionAt, type Bracket, type Source } from './source.js';
import { capitalised, orList, shortened } from './words.js';

/** A message and the reference topics worth reading with it. */
interface Wording {
  readonly message: string;
  readonly see: string[];
}

/** What alphaTab said: one of its diagnostics, as the rows look at it. */
interface Said {
  /** The number of the code: 209 for AT209. */
  readonly code: number;
  /** alphaTab's own message. */
  readonly message: string;
  /** The text of the range, as far as a message quotes it. Empty when the diagnostic has no place. */
  readonly written: string;
}

/** The same with the place it stands at. */
interface Placed extends Said {
  readonly source: Source;
  /** The offset at which the range starts. */
  readonly start: number;
}

type Row<Seen> = (seen: Seen) => Wording | undefined;

/** How much of a range a message ever looks at. */
const WRITTEN_WINDOW = 200;

// ---- Row 1: a markdown fence -----------------------------------------------------------------

const FENCE = '```';

/** Three backticks in a row, one of them at the place: any three of the five characters around it include it. */
function fence({ source, start }: Placed): Wording | undefined {
  const around = source.points.slice(Math.max(0, start - 2), start + 3).join('');
  if (!around.includes(FENCE)) return undefined;
  return { message: 'This is a markdown fence (```), not alphaTex. Remove the fence lines and send only the alphaTex text.', see: ['basics'] };
}

// ---- Row 2: a # that is no part of alphaTex ---------------------------------------------------

/** What of a value that starts with # belongs to it: everything up to whitespace or a bracket. */
const HASH_VALUE = /^#[^\s(){}]+/;

/** Inside braces a # with a word on it is a value without its quotes, such as a color. Anywhere else a # means a comment. */
function hash({ source, start }: Placed): Wording | undefined {
  // Of a value in parentheses alphaTab reports the whole list.
  const at = source.points[start] === '(' ? start + 1 : start;
  if (source.points[at] !== '#') return undefined;
  const value = braceAround(source, at) && HASH_VALUE.exec(source.points.slice(at, at + WRITTEN_WINDOW).join(''))?.[0];
  if (value) return { message: 'A value that starts with # needs quotes: write "' + shortened(value) + '" instead of ' + shortened(value) + '.', see: ['basics'] };
  return { message: 'alphaTex has no # comments. Write a comment as // up to the end of the line, or as /* ... */.', see: ['basics'] };
}

// ---- Row 3: a comma between notes ------------------------------------------------------------

/** A comma glued to a note is a parser error (AT202); one that stands alone is taken for a drum name (AT209). */
function comma({ code, written }: Placed): Wording | undefined {
  const inCode = written.includes(',') && !/^["']/.test(written);
  if (!inCode || (code !== 202 && code !== 209)) return undefined;
  return { message: 'alphaTex separates notes and values with spaces, not with commas. Write a space in place of every comma.', see: ['basics'] };
}

// ---- Row 4: note text that alphaTab takes for a drum name ------------------------------------

const DRUM_NAME = 'Unexpected percussion articulation value';

/**
 * Whether the text speaks of percussion between the last \track tag and the place. alphaTab's
 * message cannot tell: it lists the drum names on any staff whose kind is not settled yet.
 */
function onPercussionStaff({ source, start }: Placed): boolean {
  const before = codeBetween(source, 0, start).toLowerCase();
  const track = before.slice(before.lastIndexOf('\\track') + 1);
  return /percussion|\\articulation/.test(track);
}

const DRUM_SETUP = '\\articulation (defaults), written before the first note of a track for drums: \\track ("Drums") { instrument percussion } \\articulation (defaults).';

/** Row 10. alphaTab knows its drum names only after a tag. Without it, its list of the names it expects is empty. */
function drumName(seen: Placed): Wording | undefined {
  if (seen.code !== 209 || !seen.message.startsWith(DRUM_NAME)) return undefined;
  const name = seen.written.replace(/^["']|["']$/g, '');
  if (listedDrumNames().has(name.toLowerCase())) return { message: 'The drum name "' + name + '" is only known after the tag ' + DRUM_SETUP, see: ['percussion'] };
  if (!seen.message.endsWith('oneOf().') || !onPercussionStaff(seen)) return undefined;
  const nearest = nearestDrumNames(name);
  const offer = nearest.length > 0 ? ' Nearest names: ' + nearest.join(', ') + '.' : '';
  return {
    message: 'Unknown drum name "' + shortened(name) + '".' + offer + ' A name is only known after the tag ' + DRUM_SETUP + ' A drum number, such as 36, needs no tag.',
    see: ['percussion'],
  };
}

function noteText(seen: Placed): Wording | undefined {
  if (seen.code !== 209 || !seen.message.startsWith(DRUM_NAME) || onPercussionStaff(seen)) return undefined;
  return { message: 'Unknown note text "' + shortened(seen.written) + '". A note is fret.string (3.3), a pitch (C4) or r for a rest.', see: ['basics'] };
}

// ---- Row 6: a bare number on a fretted staff -------------------------------------------------

function missingString({ code, message, written }: Said): Wording | undefined {
  if (code !== 218 || !message.startsWith("Wrong note kind 'Articulation'") || !message.includes("'Fretted'")) return undefined;
  const fret = /^\d{1,2}$/.test(written) ? written : '4';
  return { message: 'The string number is missing. A fretted note is written fret.string, such as ' + fret + '.3.', see: ['basics'] };
}

// ---- Row 11: a fretted note on a staff for drums ---------------------------------------------

const NOTE_WINDOW = 12;
/** A drum with a duration, such as 36.4. With a third number it is a fretted note with its duration. */
const DRUM_WITH_DURATION = /^(\d+)\.(\d+)(?![.\d])/;

/** The first note of a staff settles its kind: a number without a string makes it a staff for drums. */
function frettedOnDrums(seen: Placed): Wording | undefined {
  const { code, message, source, start } = seen;
  if (code !== 218 || !message.startsWith("Wrong note kind 'Fretted'") || !message.includes("'Articulation'")) return undefined;
  if (!onPercussionStaff(seen)) {
    return { message: 'An earlier note of this staff is a number without a string, which makes it a staff for drums. Write every fretted note as fret.string, such as 3.3.', see: ['basics'] };
  }
  const [written, drum, duration] = DRUM_WITH_DURATION.exec(source.points.slice(start, start + NOTE_WINDOW).join('')) || [];
  if (written === undefined) return { message: 'A staff for drums has no strings, so a note cannot be written as fret.string here. Write a drum number, such as 36.', see: ['percussion'] };
  return {
    message: 'alphaTab reads ' + written + ' as fret ' + drum + ' on string ' + duration + ', and a staff for drums has no strings. For a drum with a duration write :' + duration + ' ' + drum + ' or (' + drum + ').' + duration + '.',
    see: ['percussion'],
  };
}

// ---- Row 7: a group that is not closed -------------------------------------------------------

/**
 * alphaTab reports an unclosed group where it stopped reading. Each such finding moves onto the
 * bracket that is open there: the first at a place onto the innermost one, the next onto the one
 * around it. This runs for all findings, before they are sorted, so that the order is that of the brackets.
 */
export function onOpeningBrackets(findings: readonly Finding[], source: Source): Finding[] {
  const seenAt = new Map<number, number>();
  return findings.map((finding) => {
    if (finding.id !== 'AT206' || !finding.position) return finding;
    const stopped = finding.position.start.offset;
    const earlier = seenAt.get(stopped) || 0;
    seenAt.set(stopped, earlier + 1);
    const bracket = enclosing(source, stopped, earlier);
    if (!bracket) return finding;
    return { ...finding, position: { start: positionAt(source, bracket.offset), end: positionAt(source, bracket.offset + 1) } };
  });
}

/** For a finding that stands on an opening bracket. alphaTab also says "not closed" when it gave up inside a group that the text does close. */
function unclosedGroup({ code, source, start }: Placed): Wording | undefined {
  const bracket = code === 206 ? bracketAt(source, start) : undefined;
  if (!bracket) return undefined;
  const [open, close] = bracketPair(source, bracket);
  const message =
    bracket.close === undefined
      ? 'This "' + open + '" is never closed. Add the matching "' + close + '" where the group ends.'
      : 'alphaTab stopped reading inside the group that opens with this "' + open + '", before it reached the closing "' + close + '". Something inside the group cannot be read: fix the other errors there first.';
  return { message, see: ['basics'] };
}

// ---- Row 8: arguments that do not fit --------------------------------------------------------

const SIGNATURES = 'Signatures:\n';
/** How far before the place the tag or property is looked for. */
const OWNER_WINDOW = 200;

/** The number of parameters of each signature that alphaTab's message lists, such as "(common)" and "(Number, Number)". */
function listedShape(message: string): number[] | undefined {
  const [, list] = message.split(SIGNATURES);
  if (list === undefined) return undefined;
  return list.split('\n').map((line) => (line === '()' ? 0 : line.split(',').length));
}

/** The brace the place lies in. The parentheses of an argument list in between do not count. */
function braceAround(source: Source, start: number): Bracket | undefined {
  let bracket = enclosing(source, start, 0);
  while (bracket && source.points[bracket.offset] === '(') bracket = bracket.parent;
  return bracket;
}

/**
 * The names that can own the arguments at a place, the nearest first: inside braces the
 * properties written in them, elsewhere the tags. Strings and comments are not looked into.
 */
function namesBefore({ source, start }: Placed): string[] {
  const brace = braceAround(source, start);
  const from = Math.max(brace ? brace.offset : 0, start - OWNER_WINDOW);
  const names = codeBetween(source, from, start).match(brace ? /(?<![\\\w])[A-Za-z]\w*/g : /\\[A-Za-z]\w*/g);
  return (names || []).reverse();
}

/** The first parameter of a form is a text, such as colorCode:string. */
const TAKES_TEXT = /\(\w+\??:string\b/;
const BARE_WORD = /^\(?([A-Za-z]\w*)/;

/** Some texts, such as a color, are only read in quotes. */
function missingQuotes({ code, source, start }: Placed, forms: readonly string[]): string {
  const [, word] = BARE_WORD.exec(source.points.slice(start, start + WRITTEN_WINDOW).join('')) || [];
  if (code !== 219 || word === undefined || !forms.some((form) => TAKES_TEXT.test(form))) return '';
  return ' A text needs quotes here: write "' + shortened(word) + '" instead of ' + shortened(word) + '.';
}

/**
 * alphaTab's own list of signatures leaves out the names and the mark for an optional parameter.
 * Ours comes from the reference data. The owner is the nearest name whose signatures have the
 * shape of alphaTab's list; without one, alphaTab's text stays.
 */
function wrongArguments(seen: Placed): Wording | undefined {
  const shape = seen.code === 219 || seen.code === 220 ? listedShape(seen.message) : undefined;
  if (!shape) return undefined;
  const owner = namesBefore(seen)
    .flatMap((name) => signaturesNamed(name))
    .find((entry) => entry.shape.join() === shape.join());
  if (!owner) return undefined;
  const start = seen.code === 220 ? 'Too many arguments for ' : 'The arguments do not fit ';
  const forms = owner.forms.join(' or ');
  const optional = forms.includes('?') ? ' A parameter with "?" may be left out.' : '';
  return { message: start + owner.topic + '. It is written ' + forms + '.' + optional + missingQuotes(seen, owner.forms), see: [owner.topic] };
}

// ---- Row 9: a string on a staff that has none ------------------------------------------------

function noStrings({ code, message }: Said): Wording | undefined {
  if (code !== 208 || !message.endsWith('Available range: 1-0')) return undefined;
  return {
    message:
      'This staff has no strings, so a note cannot be written as fret.string here. A piano has no strings, and an instrument name that alphaTab does not know becomes a piano (an instrument-unknown warning says so). Write the notes as pitches, such as C4, or choose an instrument with strings.',
    see: ['instruments'],
  };
}

// ---- The rows in their order -----------------------------------------------------------------

const placeRows: readonly Row<Placed>[] = [fence, hash, comma, drumName, noteText, frettedOnDrums, unclosedGroup, wrongArguments];
/** Rows 6 and 9 need no place. No diagnostic fits one of them and one of the rows above, so the order between the two lists is free. */
const textRows: readonly Row<Said>[] = [missingString, noStrings];

function firstWording<Seen>(rows: readonly Row<Seen>[], seen: Seen): Wording | undefined {
  for (const row of rows) {
    const wording = row(seen);
    if (wording) return wording;
  }
  return undefined;
}

// ---- The topics of a diagnostic that no row rewrites -----------------------------------------

/** The kinds of wrong value that AT209 reports, by the words of its message. */
const valueTopics: readonly (readonly [words: string, topic: string])[] = [
  ['duration value', 'durations'],
  ['tuplet value', 'tu'],
  ['tuning value', '\\tuning'],
  ['time signature value', '\\ts'],
  ['triplet feel value', '\\tf'],
  ['clef value', '\\clef'],
  ['articulation value', 'percussion'],
];

function topicsOf({ code, message }: Said): string[] {
  if (code >= 400) return [];
  if (code === 200 || code === 201) return ['durations'];
  const value = code === 209 ? valueTopics.find(([words]) => message.includes(words)) : undefined;
  return [value ? value[1] : 'basics'];
}

// ---- Row 5: token names, character codes, long lists -----------------------------------------

/** alphaTab's names for its tokens, as the characters themselves or as plain words. */
const tokenWords: ReadonlyMap<string, string> = new Map([
  ['Dot', '"."'],
  ['Backslash', '"\\"'],
  ['DoubleBackslash', '"\\\\"'],
  ['Pipe', '"|"'],
  ['LBrace', '"{"'],
  ['RBrace', '"}"'],
  ['LParen', '"("'],
  ['RParen', '")"'],
  ['Colon', '":"'],
  ['Asterisk', '"*"'],
  ['At', '"@"'],
  ['Ident', 'a name'],
  ['Tag', 'a tag'],
  ['Meta', 'a tag'],
  ['Arguments', 'an argument list'],
  ['Props', 'a property list'],
  ['Prop', 'a property'],
  ['Number', 'a number'],
  ['String', 'a string'],
]);

const TOKEN = /^Unexpected '(\w+)' token\. Expected one of following: ([\w,]+)$/;

function tokenWord(name: string): string {
  return tokenWords.get(name) || name;
}

/** The names of alphaTab's message about a token, as [the whole, the token it met, the tokens it expected]. */
function withoutTokenNames([, actual = '', expected = '']: readonly string[]): string {
  return capitalised(tokenWord(actual)) + ' is not expected here. Expected: ' + orList(expected.split(',').map(tokenWord)) + '.';
}

/** alphaTab prints the letters a tuning may start with as character codes: oneOf(67,68,...). */
const TUNING = "Unexpected tuning value '";

function withoutCharacterCodes(written: string): string {
  return 'Unknown tuning value "' + shortened(written) + '". A string is tuned to a note name (C, D, E, F, G, A or B), then # or b if needed, then the octave number: E4, F#2, Bb3.';
}

/**
 * alphaTab's "Unexpected ... value 'x', expected ...": the text up to the opening quote, the
 * written value, and the rest. The value may hold quotes of its own, so the last "', expected" ends it.
 */
const VALUE_MESSAGE = /^([^']*')(.*)(', expected.*)$/s;
const LIST_START = /^', expected(?: one of:?|:) (?:oneOf\()?/;

/** The list of values that ends a message, cut to ten entries. The topic holds the rest. */
function withShortList(tail: string, topic: string | undefined): string {
  const start = LIST_START.exec(tail);
  if (!start) return tail;
  const entries = tail.slice(start[0].length).replace(/\)?\.?$/, '').split(',');
  const rest = entries.length - MAX_LIST_ENTRIES;
  if (rest <= 0) return tail;
  const head = start[0].replace('oneOf(', '');
  return head + entries.slice(0, MAX_LIST_ENTRIES).join(', ') + ' ... and ' + rest + ' more' + (topic ? ' (see ' + topic + ')' : '') + '.';
}

/** alphaTab quotes the written value whole, and after it lists every value it knows. Both are cut. */
function withBoundedParts(message: string, topic: string | undefined): string {
  const parts = VALUE_MESSAGE.exec(message);
  if (!parts) return message;
  const [, head = '', value = '', tail = ''] = parts;
  return head + shortened(value) + withShortList(tail, topic);
}

/**
 * A message of alphaTab in plain words. Each message is of one kind, so the first that fits ends it:
 * a sentence of ours that quotes the written value is never read again as if alphaTab had said it.
 */
function plain({ message, written }: Said, topic: string | undefined): string {
  const token = TOKEN.exec(message);
  if (token) return withoutTokenNames(token);
  if (message.startsWith(TUNING)) return withoutCharacterCodes(written);
  return withBoundedParts(message, topic);
}

/** What alphaTab said, when no row replaces it. */
function ownWording(said: Said): Wording {
  const see = topicsOf(said);
  return { message: plain(said, see[0]), see };
}

// ---- A finding as the report words it --------------------------------------------------------

function rowWording(said: Said, start: number | undefined, source: Source): Wording | undefined {
  const placed = start === undefined ? undefined : firstWording(placeRows, { ...said, source, start });
  return placed || firstWording(textRows, said);
}

function writtenAt(finding: Finding, source: Source): string {
  if (!finding.position) return '';
  const { start, end } = finding.position;
  return source.points.slice(start.offset, Math.min(end.offset, start.offset + WRITTEN_WINDOW)).join('');
}

function alphaTabWording(finding: Finding, code: number, source: Source): Finding {
  const said: Said = { code, message: finding.message, written: writtenAt(finding, source) };
  // A hint about a habit, such as a markdown fence, hangs only on an error.
  const row = finding.severity === 'error' ? rowWording(said, finding.position?.start.offset, source) : undefined;
  const wording = row || ownWording(said);
  const message = shortened(wording.message, MAX_MESSAGE_LENGTH);
  const original = message === finding.message ? {} : { original: shortened(finding.message, MAX_ORIGINAL_LENGTH) };
  return { ...finding, message, see: wording.see, ...original };
}

const ALPHATAB_ID = /^AT(\d+)$/;

/**
 * The finding with its final wording. A problem of our own rules keeps its message; one of
 * alphaTab's gets ours where a row fits, its topics, and alphaTab's text as `original` when the
 * message is no longer alphaTab's. No message and no original grows with the text.
 */
export function reworded(finding: Finding, source: Source): Finding {
  const code = ALPHATAB_ID.exec(finding.id)?.[1];
  if (code === undefined) return { ...finding, message: shortened(finding.message, MAX_MESSAGE_LENGTH) };
  return alphaTabWording(finding, Number(code), source);
}
