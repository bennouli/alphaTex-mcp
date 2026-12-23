import { describe, expect, it } from 'vitest';
import { check } from '#dist/engine/check/check.js';
import type { OwnId, Problem, ProblemId } from '#dist/shapes.js';
import { addedAfter, offeredRest, spliced } from '../support/advice.js';
import { all, checked } from '../support/checked.js';

/**
 * Every message that names a concrete fix, followed to the letter. The table must name every id of
 * ours: one without a lever says why it has none.
 */
interface Lever {
  readonly alphatex: string;
  /** The words of the message that are followed. */
  readonly says: string;
  /** Does what the words say and nothing else. */
  readonly follow: (alphatex: string, problem: Problem) => string;
}

const t = String.raw;

function rangeOf({ id, message, position }: Problem): [from: number, to: number] {
  if (!position) throw new Error(id + ' has no position: ' + message);
  return [position.start.offset, position.end.offset];
}

/** Writes something in place of what the problem points at. */
const put = (text: string) => (alphatex: string, problem: Problem) => spliced(alphatex, ...rangeOf(problem), text);
/** Writes something right after it. */
const add = (text: string) => (alphatex: string, problem: Problem) => addedAfter(alphatex, problem, text);
/** Writes something right before it. */
const before = (text: string) => (alphatex: string, problem: Problem) => {
  const [from] = rangeOf(problem);
  return spliced(alphatex, from, from, text + ' ');
};
/** Changes a piece of the text that the message names in words. */
const change = (from: string, to: string) => (alphatex: string) => alphatex.replace(from, () => to);
/** Takes what stands in the message between two pieces of it. */
const quoted = (pattern: RegExp) => (_alphatex: string, { message }: Problem) => pattern.exec(message)?.[1] || 'the message does not say';

const own: Readonly<Record<OwnId, readonly Lever[] | { readonly noFix: string }>> = {
  'bar-too-long': [
    { alphatex: ':4 3.3 5.3 7.3 5.3 3.3 | 3.3.1 |', says: 'Remove 1/4.', follow: change('5.3 3.3 |', '5.3 |') },
    { alphatex: t`\ts (3 4) C4.1 |`, says: 'Remove 1/4.', follow: put('C4.2{d}') },
  ],
  'bar-too-short': [
    { alphatex: ':4 3.3 3.3 3.3 |', says: 'for example the rest r.4.', follow: (alphatex, problem) => addedAfter(alphatex, problem, offeredRest(problem.message) || '') },
    { alphatex: ':4 3.3 3.3 3.3 |', says: t`If this bar is meant as a pickup, write \ac at its start.`, follow: before(t`\ac`) },
    { alphatex: t`\track ("A") 3.3.4 | 3.3.1 | \track ("B") 5.3.4 | 3.3.1 |`, says: t`If this bar is meant as a pickup, write \ac at its start.`, follow: before(t`\ac`) },
    { alphatex: '3.3.1 | 3.3.2 |', says: t`If this bar is meant as a pickup, write \ac at its start.`, follow: before(t`\ac`) },
    { alphatex: t`\voice 3.3.1 | \voice 3.3.2 |`, says: 'Voice 2 must fill its bar as well: fill it up with rests, or remove it from this bar.', follow: add('r.2') },
    { alphatex: t`\voice 3.3.1 | \voice 3.3.2 |`, says: 'or remove it from this bar.', follow: put('') },
    { alphatex: t`3.3.2 \tempo (90) 5.3.2 |`, says: t`Move \tempo to the start of the bar.`, follow: () => t`\tempo (90) 3.3.2 5.3.2 |` },
    { alphatex: '3.3.4 3.3.4 . 3.3.4 3.3.4 |', says: 'a dot that stands alone starts a new bar. Remove the dot.', follow: change(' . ', ' ') },
    // The second half is a full bar of its own, so only the first lacks something, and moving the tag would not help.
    { alphatex: t`3.3.2 \ts (3 4) 5.3.2{d} |`, says: 'Add 2/4, for example the rest r.2.', follow: add('r.2') },
    { alphatex: t`3.3.2 \tempo (90) 5.3.4 |`, says: t`Move \tempo to the start of the bar and add 1/4.`, follow: () => t`\tempo (90) 3.3.2 5.3.4 r.4 |` },
    { alphatex: t`3.3.2 \tempo (90) \section ("B") 5.3.2 |`, says: t`Move \tempo and \section to the start of the bar.`, follow: () => t`\tempo (90) \section ("B") 3.3.2 5.3.2 |` },
    { alphatex: t`3.3.2 \ts (3 4) 5.3.4 |`, says: t`Move \ts to the start of the bar.`, follow: () => t`\ts (3 4) 3.3.2 5.3.4 |` },
    { alphatex: t`3.3.4 \tempo (90) 5.3.4 \section ("B") 5.3.2 |`, says: t`Move \tempo to the start of the bar.`, follow: () => t`\tempo (90) \section ("B") 3.3.4 5.3.4 5.3.2 |` },
    { alphatex: t`3.3.2 \section ("B") 5.3.1 |`, says: 'Add 2/4, for example the rest r.2.', follow: add('r.2') },
  ],
  'pickup-too-long': [{ alphatex: t`\ac 3.3.1 3.3.4 | 3.3.1 |`, says: 'remove 1/4.', follow: change(' 3.3.4', '') }],
  'pickup-voices-differ': [
    { alphatex: t`\ac \voice 3.3.4 | 3.3.1 | \voice 3.3.2 | 3.3.1 |`, says: 'Make them the same length', follow: put('3.3.4') },
    { alphatex: t`\ac \voice 3.3.4 | 3.3.1 | \voice r.2 | 3.3.1 |`, says: 'a voice that only rests can hold a single whole rest (r.1)', follow: put('r.1') },
  ],
  'pickup-mid-score': [
    { alphatex: t`3.3.1 | \ac 3.3.4 | 3.3.1 |`, says: t`Remove \ac, and fill the bar if it is short`, follow: () => '3.3.1 | 3.3.4 r.2{d} | 3.3.1 |' },
    { alphatex: t`3.3.1 | \ac 3.3.1 | 3.3.1 |`, says: t`Remove \ac`, follow: put('') },
  ],
  'grace-only-voice': [
    { alphatex: '3.3.8{gr} |', says: 'add that note', follow: add('5.3.1') },
    { alphatex: '3.3.1 | 3.3.8{gr} | 3.3.1 |', says: 'or remove the grace note.', follow: put('') },
  ],
  'tuplet-invalid': [
    { alphatex: '3.3.4{tu (0 2)}*3 r.2 |', says: 'such as {tu (3 2)} for a triplet', follow: put('tu (3 2)') },
    { alphatex: '3.3.4{tu (' + '9'.repeat(400) + ' 2)}*3 r.2 |', says: 'Write values such as {tu (3 2)}.', follow: (alphatex) => alphatex.replace(/9{400}/, '3') },
  ],
  'no-notes': [{ alphatex: t`\title ("A") `, says: 'A minimal score is one bar such as "3.3.4*4 |"', follow: (alphatex, problem) => alphatex + quoted(/such as "([^"]+)"/)(alphatex, problem) }],
  'trailing-silence': [
    { alphatex: t`\track ("A") 3.3.1 | 3.3.1 | \track ("B") 3.3.1 |`, says: 'Write the missing bars', follow: (alphatex) => alphatex + ' 5.3.1 |' },
    { alphatex: t`\track ("A") 3.3.1 | 3.3.1 | \track ("B") 3.3.1 |`, says: 'or fill them with whole rests (r.1)', follow: (alphatex) => alphatex + ' r.1 |' },
  ],
  'ts-conflict': [
    { alphatex: t`\track ("A") \ts (3 4) 3.3.2{d} | \track ("B") \ts (4 4) 3.3.2{d} |`, says: 'write it once, where the bar is written first', follow: put('') },
    { alphatex: t`\track ("A") \ts (3 4) 3.3.2{d} | \track ("B") \ts (4 4) 3.3.2{d} |`, says: 'or write the same one everywhere', follow: put(t`\ts (3 4)`) },
  ],
  'ts-not-applied': [
    {
      alphatex: t`\track ("A") 3.3.1 | 3.3.2{d} | 3.3.2{d} | \track ("B") 3.3.1 | \ts (3 4) 3.3.2{d} | 3.3.2{d} |`,
      says: t`Write \ts (3 4) where bar 2 is written first: in track 1, staff 1 (line 1, column 22).`,
      follow: (alphatex) => spliced(alphatex, 21, 21, t`\ts (3 4) `),
    },
  ],
  'fret-negative': [
    { alphatex: '-1.3.1 |', says: 'write a fret of zero or more', follow: put('1.3') },
    { alphatex: '3.3.2 -1.3.2 |', says: 'or "-.3" for a tied note', follow: put('-.3') },
  ],
  'fret-above-30': { noFix: 'the message only asks to check the number' },
  'tempo-not-positive': [{ alphatex: t`\tempo (0) 3.3.1 |`, says: 'such as 120.', follow: put('120') }],
  'instrument-unknown': [
    { alphatex: t`\track ("P") { instrument piano } C4.1 |`, says: 'Nearest valid names: ', follow: (alphatex, problem) => put(quoted(/names: (\w+)/)(alphatex, problem))(alphatex, problem) },
    { alphatex: t`\track ("D") { instrument drums } :4 36 38 36 38 |`, says: 'For a drum kit write percussion', follow: put('percussion') },
  ],
  'instrument-number-out-of-range': [
    { alphatex: '3.3.1{instrument 200} |', says: 'Write a General MIDI program number from 0 to 127', follow: put('127') },
    { alphatex: '3.3.1{instrument -1} |', says: 'or an instrument name', follow: put('violin') },
  ],
  'capo-negative': [{ alphatex: t`\capo (-1) 3.3.1 |`, says: 'Write zero for no capo', follow: put('0') }],
  'repeat-count-below-1': [{ alphatex: t`\ro 3.3.1 | \rc (0) 3.3.1 |`, says: 'Write a count of at least 1.', follow: put('1') }],
  'note-swallowed': [
    { alphatex: t`\section "Verse" C4 D4 E4 F4 |`, says: t`Write the arguments in parentheses: \section ("Verse") C4.`, follow: change(t`\section "Verse" C4`, t`\section ("Verse") C4`) },
    { alphatex: t`\section "Verse" C4 D4 E4 F4 G4 |`, says: 'If it is meant as an argument, write it in the parentheses too.', follow: change('"Verse" C4', '("Verse" C4)') },
    { alphatex: t`\track (C4 E4).4 C4 C4 C4 |`, says: t`write \track () (C4 E4).4.`, follow: change(t`\track`, t`\track ()`) },
    { alphatex: t`3.3.1 | \rc 3.3.4 3.3 3.3 3.3 |`, says: t`write it in parentheses before the music. The tag is written \rc (repeats:number).`, follow: change(t`\rc 3.3.4`, t`\rc (2) 3.3.4`) },
  ],
  'byte-order-mark': [{ alphatex: String.fromCharCode(0xfeff) + '3.3.1 |', says: 'Send the text again without that character.', follow: put('') }],
  'alphatab-exception': [
    { alphatex: t`\track ("D") { instrument percussion } :4 36 88 36 38 |`, says: '33 to 87', follow: put('87') },
    {
      alphatex: t`\track ("D") { instrument percussion } \articulation (defaults) SnareHit3.1 |`,
      says: 'Write another drum from the topic percussion, such as SnareHit.',
      follow: put('SnareHit'),
    },
    {
      alphatex: t`\tuning (3) 3.3.1 |`,
      says: t`It is written \tuning (mode:piano|none|voice) or \tuning (strings:name...).`,
      follow: change('(3)', '(E4 B3 G3 D3 A2 D2)'),
    },
    { alphatex: ':4 12 14 15 12 |', says: 'such as 12.3.', follow: (alphatex) => alphatex.replace(/ (1\d)/g, ' $1.3') },
  ],
  'mapping-unverified': { noFix: 'a limit of the checker: tests/check/report.test.ts' },
  'checker-failure': { noFix: 'a fault of the checker: tests/check/report.test.ts' },
};

/** The messages of alphaTab that ours replace, by the row of rewrite.ts. */
const rewritten: readonly (readonly [row: string, id: ProblemId, ...Lever[]])[] = [
  ['fence', 'AT209', { alphatex: '```alphatex\n3.3.1 |\n```', says: 'Remove the fence lines', follow: () => '3.3.1 |' }],
  ['hash comment', 'AT209', { alphatex: '3.3.1 | # outro', says: 'Write a comment as // up to the end of the line', follow: change('#', '//') }],
  ['hash value', 'AT205', { alphatex: t`\track ("A") { color #FF0000 } 3.3.1 |`, says: 'write "#FF0000" instead of #FF0000.', follow: change('#FF0000', '"#FF0000"') }],
  ['comma', 'AT202', { alphatex: '(0.1,1.2,0.3).1 |', says: 'Write a space in place of every comma.', follow: (alphatex) => alphatex.replaceAll(',', ' ') }],
  ['comma that stands alone', 'AT209', { alphatex: '3.3.2 , 3.3.2 |', says: 'Write a space in place of every comma.', follow: (alphatex) => alphatex.replaceAll(',', ' ') }],
  [
    'drum name without its tag',
    'AT209',
    {
      alphatex: t`\track ("Drums") { instrument percussion } KickHit.1 |`,
      says: t`\track ("Drums") { instrument percussion } \articulation (defaults)`,
      follow: change('percussion }', t`percussion } \articulation (defaults)`),
    },
  ],
  [
    'unknown drum name',
    'AT209',
    {
      alphatex: t`\track ("Drums") { instrument percussion } Snare.1 |`,
      says: 'Nearest names: snarehit, ',
      follow: (alphatex) => alphatex.replace('percussion }', () => t`percussion } \articulation (defaults)`).replace('Snare', 'snarehit'),
    },
    { alphatex: t`\track ("Drums") { instrument percussion } :4 Snare 38 38 38 |`, says: 'A drum number, such as 36, needs no tag.', follow: put('36') },
  ],
  [
    'note text',
    'AT209',
    { alphatex: 'H4.1 |', says: 'fret.string (3.3)', follow: put('3.3') },
    { alphatex: 'H4.1 |', says: 'a pitch (C4)', follow: put('C4') },
    { alphatex: 'R.1 |', says: 'r for a rest', follow: put('r') },
  ],
  ['bare number between fretted notes', 'AT218', { alphatex: ':4 3.3 5 7.3 5.3 |', says: 'such as 5.3.', follow: put('5.3') }],
  [
    'fretted note after a bare number',
    'AT218',
    { alphatex: ':4 40 3.3 3.3 3.3 |', says: 'Write every fretted note as fret.string', follow: change('40', '4.3') },
  ],
  [
    'duration on a drum number',
    'AT218',
    { alphatex: t`\track ("D") { instrument percussion } 36.1 |`, says: 'write :1 36', follow: change('36.1', ':1 36') },
    { alphatex: t`\track ("D") { instrument percussion } 36.1 |`, says: 'or (36).1.', follow: change('36.1', '(36).1') },
  ],
  ['unclosed group', 'AT206', { alphatex: '(0.1 1.2', says: 'Add the matching ")" where the group ends.', follow: (alphatex) => alphatex + ').1 |' }],
  ['arguments that do not fit', 'AT219', { alphatex: t`\ts (3) 3.3.2{d} |`, says: t`or \ts (numerator:number denominator:number).`, follow: change('(3)', '(3 4)') }],
  ['a string without quotes', 'AT219', { alphatex: t`\track ("A") { color red } 3.3.1 |`, says: 'write "red" instead of red.', follow: change('red', '"red"') }],
  ['too many arguments', 'AT220', { alphatex: '3.3.4{tu 3 2 1}*3 r.2 |', says: 'or tu (numerator:number denominator:number).', follow: change('3 2 1', '(3 2)') }],
  [
    'no strings',
    'AT208',
    { alphatex: t`\track ("P") { instrument acousticgrandpiano } 3.3.1 |`, says: 'Write the notes as pitches, such as C4', follow: change('3.3.1', 'C4.1') },
    { alphatex: t`\track ("P") { instrument acousticgrandpiano } 3.3.1 |`, says: 'or choose an instrument with strings', follow: change('acousticgrandpiano', 'acousticguitarsteel') },
  ],
];

/** Follows the words of the first problem with this id, and expects a score without any problem. */
function expectLever(id: ProblemId, { alphatex, says, follow }: Lever): void {
  const problem = all(checked(alphatex)).find((found) => found.id === id);
  if (!problem) throw new Error(alphatex + ' does not raise ' + id + ': ' + JSON.stringify(all(check(alphatex)), null, 1));
  expect(problem.message).toContain(says);
  const fixed = follow(alphatex, problem);
  expect(fixed).not.toBe(alphatex);
  const report = checked(fixed);
  expect({ fixed, valid: report.valid, problems: all(report).map((left) => left.id + ': ' + left.message) }).toEqual({ fixed, valid: true, problems: [] });
}

describe('every fix that a message of ours names leads to a valid score', () => {
  const cases = Object.entries(own).flatMap(([id, levers]) => ('noFix' in levers ? [] : levers.map((lever) => ({ id: id as OwnId, name: lever.alphatex.slice(0, 80), lever }))));
  it.each(cases)('$id: $name', ({ id, lever }) => expectLever(id, lever));
});

describe('every fix that ours names in place of a message of alphaTab leads to a valid score', () => {
  const cases = rewritten.flatMap(([row, id, ...levers]) => levers.map((lever) => ({ row, id, lever })));
  it.each(cases)('$row ($id): $lever.says', ({ id, lever }) => expectLever(id, lever));
});

describe('advice that would not help is not given', () => {
  it('no pickup where another voice or track fills the bar', () => {
    for (const alphatex of [t`\track ("A") 3.3.4 | \track ("B") 3.3.1 |`, t`\voice 3.3.1 | \voice 3.3.2 |`, t`\track ("A") 3.3.4 | \track ("B") 3.3.2 |`]) {
      const report = checked(alphatex);
      expect(report.errorCount, alphatex).toBeGreaterThan(0);
      for (const { message, see } of report.errors) {
        expect(message).not.toContain('pickup');
        expect(see).not.toContain(t`\ac`);
      }
    }
  });

  it('but where the other one holds a whole rest, which fits every bar', () => {
    const [problem] = checked(t`\track ("A") 3.3.4 | \track ("B") r.1 |`).errors;
    expect(problem?.message).toContain('meant as a pickup');
    expect(checked(t`\track ("A") \ac 3.3.4 | \track ("B") r.1 |`).valid).toBe(true);
  });
});
