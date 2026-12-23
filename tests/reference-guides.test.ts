import { documentation } from '@coderline/alphatab-language-server';
import { describe, expect, it } from 'vitest';
import { instrumentNames } from '#dist/engine/check/instruments.js';
import { parse } from '#dist/engine/parse.js';
import { referenceIndex } from '#dist/engine/reference/answer.js';
import { acceptedDrumRanges, drumList, drumNames } from '#dist/engine/reference/drums.js';
import { entryText } from '#dist/engine/reference/format.js';
import { instrumentList } from '#dist/engine/reference/own.js';
import { MAX_REFERENCE_LENGTH } from '#dist/limits.js';
import { guideTopics } from '#dist/shapes.js';
import { all, checked } from './support/checked.js';
import { bareArguments, beatsOf, blocksOf, drumsOf, examplesOf, expectClean, guideText, notesOf, pairsOf, pitchesOf, prove, scoreOf, signaturesOf, spansOf, staffOf, unprovenSpans, type Claim } from './support/content.js';

const t = String.raw;
const standardGuitar = [64, 59, 55, 50, 45, 40];
const standardBass = [43, 38, 33, 28];
const clef = { neutral: 0, F4: 3, G2: 4 };
const drums = t`\track ("D") { instrument percussion } `;
const named = drums + t`\articulation (defaults) `;
type Read = NonNullable<Claim['facts']>[number][1];

/** The cells of the rows of the tables of a guide, without the heading rows. */
function rowsOf(guide: string): string[][] {
  const rows = guide.split('\n').filter((line) => line.startsWith('| ') && !line.startsWith('|---'));
  return rows.map((row) => row.split('|').slice(1, -1).map((cell) => cell.trim()));
}

describe('every guide', () => {
  /** A guide with fewer examples than this has lost some. */
  const fewest: Record<string, number> = { basics: 4, durations: 7, percussion: 5, instruments: 2, examples: 8 };

  it.each(guideTopics)('%s: every example is a complete score, valid and without a warning', (topic) => {
    const guide = guideText(topic);
    const blocks = blocksOf(guide);
    expect(blocks.length).toBeGreaterThanOrEqual(fewest[topic] || Infinity);
    // Every fence is an example: a fence without the language would hide its text from this test.
    expect(guide.split('\n').filter((line) => line.startsWith('```'))).toHaveLength(2 * blocks.length);
    for (const block of blocks) {
      expect(block.language).toBe('alphatex');
      expectClean(block.text);
    }
  });

  it('writes the arguments of every tag in parentheses, in examples and in running text, except in the forms it calls wrong', () => {
    const wrong = new Set(pairsOf(guideText('basics')).map((pair) => pair.wrong));
    const texts = guideTopics.flatMap((topic) => [...examplesOf(guideText(topic)), ...spansOf(guideText(topic))]).filter((text) => !wrong.has(text));
    expect(texts.flatMap(bareArguments)).toEqual([]);
    expect(bareArguments(t`\title "Song" \tempo (120) \ts 3 4 3.3.2{d} |`)).toEqual([t`\title "Song"`, t`\ts 3 4`]);
  });

  it.each(guideTopics)('%s: is read in one reply, whole', (topic) => {
    const entry = referenceIndex().find((found) => found.topic === topic);
    expect(entry && entryText(entry).length).toBeLessThanOrEqual(MAX_REFERENCE_LENGTH);
  });

  it('only the basics list mistakes as wrong and right forms; they are proven there', () => {
    for (const topic of guideTopics.filter((name) => name !== 'basics')) expect(pairsOf(guideText(topic))).toEqual([]);
  });
});

describe('durations', () => {
  const guide = guideText('durations');
  const tuplets = [[3, 2], [5, 4], [6, 4], [7, 4], [9, 8], [10, 8], [11, 8], [12, 8]] as const;
  /** Rests that fill a bar of 4/4 after so many eighths. */
  const restOf: Record<number, string> = { 2: ' r.4 r.2', 4: ' r.2', 8: '' };
  const tupletBar = (beats: number, inTimeOf: number) => '3.3.8{tu ' + beats + '}*' + beats + restOf[inTimeOf] + ' |';

  const fills: readonly (readonly [signature: string, holds: string, tag: string, bars: readonly string[]])[] = [
    ['4/4 (default)', '4 quarters', '', [':4 3.3 5.3 7.3 5.3', ':8 3.3*8', '3.3.2{d} 5.3.4']],
    ['3/4', '3 quarters', t`\ts (3 4) `, ['3.3.2{d}', ':4 3.3 5.3 7.3']],
    ['2/4', '2 quarters', t`\ts (2 4) `, ['3.3.2', ':8 3.3*4']],
    ['6/8', '6 eighths', t`\ts (6 8) `, [':8 3.3*6', '3.3.4{d} 5.3.4{d}']],
    ['12/8', '12 eighths', t`\ts (12 8) `, ['3.3.4{d}*4']],
    ['5/4', '5 quarters', t`\ts (5 4) `, ['3.3.2{d} 5.3.2']],
  ];

  const claims: readonly Claim[] = [
    {
      says: '`1` whole, `2` half, `4` quarter, `8` eighth, `16` sixteenth, `32`, `64`, `128`, `256`. Longer than a whole note: `-2` lasts two whole notes, `-4` four. Every other number is an error.',
      valid: ['3.3.1 | 3.3.2*2 | 3.3.4*4 | 3.3.8*8 | 3.3.16*16 | 3.3.32*32 | 3.3.64*64 | 3.3.128*128 | 3.3.256*256 |', t`\ts (8 4) 3.3.-2 | \ts (16 4) 3.3.-4 |`],
      problems: [
        ['3.3.16 |', 'bar-too-short', 'add up to 1/16'],
        ['3.3.128 |', 'bar-too-short', 'add up to 1/128'],
        ['3.3.256 |', 'bar-too-short', 'add up to 1/256'],
        ['3.3.-2 |', 'bar-too-long', 'add up to 8/4'],
        ['3.3.-4 |', 'bar-too-long', 'add up to 16/4'],
        ...[0, 3, 5, 6, 7, 9, 10, 12, 24, 48, 100, 512, -1, -3, -8].map((number) => ['3.3.' + number + ' |', 'AT209'] as const),
      ],
    },
    {
      says: 'After the note, with a dot: `3.3.4`, `C4.8`, `r.2`, `x.3.16`. After a chord, once: `(0.1 1.2).2`.',
      valid: ['3.3.4 x.3.16 r.16 r.8 (0.1 1.2).2 |', 'C4.8 r.8 r.4 r.2 |'],
      facts: [['3.3.4 x.3.16 r.16 r.8 (0.1 1.2).2 |', (score) => beatsOf(score).map((beat) => beat.duration), [4, 16, 16, 8, 2]]],
    },
    {
      says: 'As a range: `:8` sets the duration of all beats after it, until the next `:` or the next beat with a duration of its own.',
      valid: [':8 3.3 5.3 7.3 5.3 :16 3.3 5.3 7.3 5.3 3.3.4 |'],
      facts: [[':8 3.3 5.3 7.3 5.3 :16 3.3 5.3 7.3 5.3 3.3.4 |', (score) => beatsOf(score).map((beat) => beat.duration), [8, 8, 8, 8, 16, 16, 16, 16, 4]]],
    },
    {
      says: 'A beat without a duration takes that of the beat before it. A score starts with quarters.',
      valid: ['3.3 5.3 7.3 5.3 |', '3.3.8 5.3 7.3 5.3 r.2 |'],
      facts: [
        ['3.3 5.3 7.3 5.3 |', (score) => beatsOf(score).map((beat) => beat.duration), [4, 4, 4, 4]],
        ['3.3.8 5.3 7.3 5.3 r.2 |', (score) => beatsOf(score).map((beat) => beat.duration), [8, 8, 8, 8, 2]],
      ],
    },
    {
      says: 'The duration carries on over bar lines, and also into the next voice, staff and track. Give the first beat after `\\voice`, `\\staff` and `\\track` its own duration.',
      valid: [':8 3.3*8 | 3.3*8 |', t`\track ("A") :8 3.3*8 | \track ("B") 3.3.4 5.3 7.3 5.3 |`, t`\track ("A") \staff :8 3.3*8 | \staff 3.3.4 5.3 7.3 5.3 |`, t`\voice :8 3.3*8 | \voice 5.4.4 5.4 5.4 5.4 |`],
      problems: [
        [t`\track ("A") :8 3.3*8 | \track ("B") 3.3 5.3 7.3 5.3 |`, 'bar-too-short', 'add up to 2/4'],
        [t`\track ("A") \staff :8 3.3*8 | \staff 3.3 5.3 7.3 5.3 |`, 'bar-too-short', 'add up to 2/4'],
        [t`\voice :8 3.3*8 | \voice 5.4 5.4 5.4 5.4 |`, 'bar-too-short', 'add up to 2/4'],
      ],
    },
    {
      says: 'A drum number takes no dot and duration: `36.4` is fret 36 on string 4. Use `:4 36`, or a chord of one: `(36).4`. A drum name takes one: `KickHit.4`.',
      valid: [drums + ':4 36 (36).4 r.2 |', named + 'KickHit.4 r.4 r.2 |'],
      problems: [[drums + '36.4 r.4 r.2 |', 'AT218']],
      facts: [
        ['36.4 r.4 r.2 |', (score) => [notesOf(score)[0]?.fret, pitchesOf(score)[0]], [36, 86]],
        [drums + ':4 36 (36).4 r.2 |', (score) => [drumsOf(score), beatsOf(score).map((beat) => beat.duration)], [[36, 36], [4, 4, 2]]],
        [named + 'KickHit.4 r.4 r.2 |', (score) => [drumsOf(score), beatsOf(score).map((beat) => beat.duration)], [[35], [4, 4, 2]]],
      ],
    },
    {
      says: '`{d}` after the duration makes the beat half as long again: `3.3.4{d}` lasts 3/8. `{dd}` adds three quarters: `3.3.4{dd}` lasts 7/16.',
      problems: [
        ['3.3.4{d} |', 'bar-too-short', 'add up to 3/8'],
        ['3.3.4{dd} |', 'bar-too-short', 'add up to 7/16'],
      ],
      facts: [['3.3.4{d} 3.3.8 3.3.4{dd} 3.3.16 |', (score) => beatsOf(score).map((beat) => beat.dots), [1, 0, 2, 0]]],
    },
    {
      says: '`{tu 3}` makes a beat one of three that take the time of two. Write it on every beat of the group, or once on a range.',
      valid: ['3.3.8{tu 3} 5.3.8{tu 3} 7.3.8{tu 3} r.4 r.2 |', ':8{tu 3} 3.3 5.3 7.3 :4 r :2 r |'],
      facts: [['3.3.8{tu 3} 5.3.8{tu 3} 7.3.8{tu 3} r.4 r.2 |', (score) => beatsOf(score).map((beat) => [beat.tupletNumerator, beat.tupletDenominator]), [[3, 2], [3, 2], [3, 2], [-1, -1], [-1, -1]]]],
    },
    ...tuplets.map(([beats, inTimeOf]): Claim => ({
      says: '| `{tu ' + beats + '}` | ' + beats + ' | ' + inTimeOf + ' |',
      // So many eighths last as long as the plain eighths of the last column.
      valid: [tupletBar(beats, inTimeOf)],
      facts: [[tupletBar(beats, inTimeOf), (score) => [beatsOf(score)[0]?.tupletNumerator, beatsOf(score)[0]?.tupletDenominator], [beats, inTimeOf]]],
    })),
    {
      says: 'Any other single number is an error. Two numbers in parentheses give any other ratio: `{tu (5 2)}` is five in the time of two.',
      valid: ['3.3.8{tu (5 2)}*5 r.4 r.2 |'],
      problems: [0, 1, 2, 4, 8, 13, 14, 15, 16].map((number) => ['3.3.8{tu ' + number + '} r.8 r.4 r.2 |', 'AT209'] as const),
      facts: [['3.3.8{tu (5 2)}*5 r.4 r.2 |', (score) => [beatsOf(score)[0]?.tupletNumerator, beatsOf(score)[0]?.tupletDenominator], [5, 2]]],
    },
    {
      says: 'Three eighth triplets last one quarter, three quarter triplets one half, six sixteenth sextuplets one quarter.',
      valid: ['3.3.8{tu 3}*3 r.4 r.2 |', '3.3.4{tu 3}*3 r.2 |', '3.3.16{tu 6}*6 r.4 r.2 |'],
    },
    {
      says: 'On a range: `:8{tu 3}` makes every beat after it a triplet eighth, until the next `:`. A duration of its own does not end it: after `:8{tu 3}`, `3.3.4` is a triplet quarter. Write `:8` or `:4` to go back to plain beats.',
      valid: [':8{tu 3} 3.3 5.3 7.3 :8 3.3 5.3 :4 3.3 5.3 |', ':8{tu 3} 3.3 5.3 7.3 3.3.4 5.3.4 7.3.4 :4 3.3 |'],
      problems: [[':8{tu 3} 3.3 5.3 7.3 3.3.4 5.3.4 |', 'bar-too-short', 'add up to 7/12']],
    },
    {
      says: '`*4` after the duration writes the same beat four times: `3.3.8*4` is four eighths, `r.4*2` two quarter rests. Effects stand before it: `3.3.8{d}*2`.',
      valid: ['3.3.8*4 r.4*2 |', '3.3.8{d}*2 r.8 r.2 |'],
      problems: [['3.3.8*2{d} r.8 r.2 |', 'AT304']],
      facts: [['3.3.8*4 r.4*2 |', (score) => beatsOf(score).map((beat) => [beat.isRest, beat.duration]), [[false, 8], [false, 8], [false, 8], [false, 8], [true, 4], [true, 4]]]],
    },
    {
      says: 'A tied note sounds on from the note before it and adds its own duration. The note before can be in the bar before.',
      valid: ['3.3.1 | -.3.1 |', 'C4.1 | C4{t}.1 |'],
      facts: [['3.3.1 | -.3.1 |', (score) => notesOf(score).map((note) => [note.isTieDestination, note.realValue]), [[false, 58], [true, 58]]]],
    },
    {
      says: 'Fretted: `-` in place of the fret, with the string: `3.3.2 -.3.2`.',
      valid: ['3.3.2 -.3.2 |'],
      facts: [['3.3.2 -.3.2 |', (score) => notesOf(score).map((note) => note.isTieDestination), [false, true]]],
    },
    {
      says: 'Pitched: `{t}` on the repeated note: `C4.2 C4{t}.2`. Do not write `-.2` for a pitched note: that is a tie on string 2.',
      valid: ['C4.2 C4{t}.2 |'],
      problems: [['C4.2 -.2 |', 'AT218']],
      facts: [
        ['C4.2 C4{t}.2 |', (score) => notesOf(score).map((note) => note.isTieDestination), [false, true]],
        // On a staff with strings the same text is a tie on string 2, with the duration that came along.
        ['3.2.2 -.2 |', (score) => notesOf(score).map((note) => [note.isTieDestination, note.realValue]), [[false, 62], [true, 62]]],
      ],
    },
    {
      says: '`{gr}` after the duration makes a beat a grace beat before the next beat. It takes no time in the bar. `{gr ob}` puts it on the beat. A voice whose bar holds only grace beats is an error.',
      valid: ['3.3.16{gr} 5.3.1 |', '3.3.16{gr ob} 5.3.1 |'],
      problems: [['3.3.16{gr} |', 'grace-only-voice']],
      // alphaTab's numbers: 2 is a grace beat before the beat, 1 one on the beat, 0 none.
      facts: [['3.3.16{gr} 5.3.1 | 3.3.16{gr ob} 5.3.1 |', (score) => beatsOf(score).map((beat) => beat.graceType), [2, 0, 1, 0]]],
    },
    {
      says: 'The beats of a voice in a bar must add up exactly to the time signature. Grace beats count nothing; rests, ties and dead notes count like notes.',
      valid: ['3.3.4 -.3.4 x.3.4 r.4 |', '3.3.16{gr} 3.3.4 -.3.4 x.3.4 r.4 |'],
      problems: [
        ['3.3.4 -.3.4 x.3.4 |', 'bar-too-short', 'add up to 3/4'],
        ['3.3.4 -.3.4 x.3.4 r.4 r.4 |', 'bar-too-long', 'add up to 5/4'],
      ],
    },
    ...fills.map(([signature, holds, tag, bars]): Claim => ({
      says: '| ' + signature + ' | ' + holds + ' | ' + bars.map((bar) => '`' + bar + '`').join(' or ') + ' |',
      valid: bars.map((bar) => tag + bar + ' |'),
      // One eighth more is too much, in every one of these.
      problems: bars.map((bar) => [tag + bar + ' r.8 |', 'bar-too-long'] as const),
    })),
    {
      says: 'Too short: alphatex_validate says how much is missing ("add up to 3/4, but the bar is 4/4"). Add notes or rests of that length.',
      valid: [':4 3.3 5.3 7.3 r |'],
      problems: [[':4 3.3 5.3 7.3 |', 'bar-too-short', 'add up to 3/4, but the bar is 4/4. Add 1/4']],
    },
    {
      says: 'Too long: move the surplus into the next bar, or shorten a beat.',
      valid: [':4 3.3 5.3 7.3 5.3 | 3.3 r.2{d} |'],
      problems: [[':4 3.3 5.3 7.3 5.3 3.3 |', 'bar-too-long', 'Remove 1/4']],
    },
    {
      says: '`r.1` alone fills a bar in every time signature. In 3/4 a whole note `C4.1` is too long, the lone rest `r.1` is not.',
      valid: [t`\ts (3 4) r.1 | \ts (6 8) r.1 | \ts (2 4) r.1 | \ts (5 4) r.1 | \ts (12 8) r.1 |`],
      problems: [
        [t`\ts (3 4) C4.1 |`, 'bar-too-long'],
        [t`\ts (3 4) r.1 r.4 |`, 'bar-too-long'],
      ],
    },
    {
      says: 'A bar with no beats at all is allowed and silent, so `| |` adds a silent bar.',
      valid: ['3.3.1 | | 3.3.1 |'],
      facts: [['3.3.1 | | 3.3.1 |', (score) => staffOf(score).bars.map((bar) => bar.isEmpty), [false, true, false]]],
    },
    {
      says: '`\\ac` at the start of a bar makes it a pickup bar, as long as its beats. Use it for the first bar.',
      valid: [t`\ac 3.3.8 | 3.3.1 |`, t`\ac 3.3.2{d} | 3.3.1 |`],
      problems: [['3.3.8 | 3.3.1 |', 'bar-too-short']],
      facts: [[t`\ac 3.3.8 | 3.3.1 |`, (score) => score.masterBars.map((bar) => bar.isAnacrusis), [true, false]]],
    },
    {
      says: 'With `\\voice`, every voice fills the bar on its own. Fill what a voice does not play with rests.',
      valid: [t`\voice 3.3.1 | \voice 5.4.2 r.2 |`],
      problems: [[t`\voice 3.3.1 | \voice 5.4.2 |`, 'bar-too-short', 'Voice 2']],
    },
    {
      says: 'Two voices on one staff, each filling both bars:',
      facts: [[examplesOf(guide).at(-1) || '', (score) => staffOf(score).bars.map((bar) => bar.voices.map((voice) => voice.beats.length)), [[8, 2], [1, 1]]]],
    },
  ];

  it.each(claims)('$says', (claim) => {
    prove(guide, claim);
  });

  it('the table of tuplets has a row for every number alphaTab takes, and no other', () => {
    const numbers = rowsOf(guide).flatMap(([written = '']) => /^`\{tu (?<number>\d+)\}`$/.exec(written)?.groups?.['number'] || []);
    expect(numbers).toEqual(['3', '5', '6', '7', '9', '10', '11', '12']);
    const message = parse('3.3.8{tu 4} |').diagnostics.map((found) => found.message).join();
    expect(message).toContain('expected: 3, 5, 6, 7, 9, 10, 11 or 12');
  });

  it('no inline code stands in the guide that a proof has not run through alphaTab', () => {
    expect(unprovenSpans(guide, claims, [])).toEqual([]);
  });
});

describe('percussion', () => {
  const guide = guideText('percussion');
  const names = drumNames();
  const namesOf = (number: number) => names.filter((drum) => drum.number === number).map((drum) => drum.name);

  const claims: readonly Claim[] = [
    {
      says: '`instrument percussion` in the braces of `\\track` makes its staff a percussion staff.',
      valid: [drums + ':4 36 38 36 38 |'],
      facts: [
        [drums + ':4 36 38 36 38 |', (score) => [staffOf(score).isPercussion, notesOf(score).every((note) => note.isPercussion)], [true, true]],
        [t`\track ("D") { instrument acousticgrandpiano } C4.1 |`, (score) => staffOf(score).isPercussion, false],
      ],
    },
    {
      says: '`\\clef (neutral)` at the start of the first bar gives it the percussion clef. Without it alphaTab draws a treble clef.',
      valid: [drums + t`\clef (neutral) :4 36 38 36 38 |`],
      facts: [
        [drums + t`\clef (neutral) :4 36 38 36 38 |`, (score) => staffOf(score).bars[0]?.clef, clef.neutral],
        [drums + ':4 36 38 36 38 |', (score) => staffOf(score).bars[0]?.clef, clef.G2],
        // The treble clef is the one a staff has when nothing is said.
        ['C4.1 |', (score) => staffOf(score).bars[0]?.clef, clef.G2],
      ],
    },
    {
      says: 'A drum number takes no dot and duration: `36.4` is fret 36 on string 4, and an error on a percussion staff. Set the duration before the beats with `:4`, `:8` or `:16`, or write a chord of one drum: `(36).4`.',
      valid: [drums + ':4 36 :8 36 36 :16 36 36 36 36 (36).4 |'],
      problems: [[drums + '36.4 38.4 36.4 38.4 |', 'AT218']],
      facts: [
        [drums + ':4 36 :8 36 36 :16 36 36 36 36 (36).4 |', (score) => beatsOf(score).map((beat) => beat.duration), [4, 8, 8, 16, 16, 16, 16, 4]],
        ['36.4 r.4 r.2 |', (score) => [notesOf(score)[0]?.fret, notesOf(score)[0]?.isPercussion], [36, false]],
      ],
    },
    {
      says: 'Drums that are hit together are a chord: `(36 42)`. A chord takes a duration as everywhere: `(36 42).8`.',
      valid: [drums + ':2 (36 42) (36 42).8 r.8 r.4 |'],
      facts: [[drums + ':2 (36 42) (36 42).8 r.8 r.4 |', (score) => beatsOf(score).map((beat) => [beat.notes.length, beat.duration]), [[2, 2], [2, 8], [0, 8], [0, 4]]]],
    },
    {
      says: '`r` is a rest. `r.1` alone fills a bar.',
      valid: [drums + t`:4 36 r 38 r | r.1 | \ts (6 8) r.1 |`],
      facts: [[drums + t`:4 36 r 38 r | r.1 | \ts (6 8) r.1 |`, (score) => beatsOf(score).map((beat) => beat.isRest), [false, true, false, true, true, true]]],
    },
    {
      says: 'Effects stand in braces right after the number: `38{g}` ghost note, `38{ac}` accent, `36{d}` dotted. `42*8` is the same beat eight times. `:16{tu 6}` starts sextuplets, as the topic durations describes.',
      valid: [drums + ':4 38{g} 38{ac} 36{d} :8 38 | :8 42*8 | :16{tu 6} 38 38 38 38 38 38 :4 36 36 36 |'],
      facts: [
        [
          drums + ':4 38{g} 38{ac} 36{d} :8 38 | :8 42*8 | :16{tu 6} 38 38 38 38 38 38 :4 36 36 36 |',
          (score) => {
            const [ghost, accent, dotted] = beatsOf(score);
            const bars = staffOf(score).bars.map((bar) => bar.voices[0]?.beats.length);
            return [ghost?.notes[0]?.isGhost, (accent?.notes[0]?.accentuated || 0) > 0, dotted?.dots, bars, beatsOf(score)[12]?.tupletNumerator];
          },
          [true, true, 1, [4, 8, 9], 6],
        ],
      ],
    },
    {
      says: 'With `\\articulation (defaults)` before the first note, a drum can also be written by name. A name ignores letter case and takes a dot and duration: `KickHit.4`. Names and numbers mix: `(KickHit 42).8`.',
      valid: [named + 'KickHit.4 kickhit.4 KICKHIT.4 (KickHit 42).8 36.8 |'.replace('36.8', 'r.8')],
      facts: [[named + 'KickHit.4 kickhit.4 KICKHIT.4 (KickHit 42).8 r.8 |', (score) => [drumsOf(score), beatsOf(score).map((beat) => beat.duration)], [[35, 35, 35, 35, 42], [4, 4, 4, 8, 8]]]],
    },
    {
      says: 'Without `\\articulation (defaults)` a name is an error on a staff with `instrument percussion`.',
      problems: [[drums + 'KickHit.4 r.4 r.2 |', 'AT209']],
      valid: [named + 'KickHit.4 r.4 r.2 |'],
    },
    {
      says: 'Use only these names. The table in alphaTab\'s own entry `\\articulation` has names and numbers that the parser does not accept, and `SnareHit3` and `TinkleBellHat` make alphaTab fail.',
      problems: [
        [named + 'SnareHit3.1 |', 'alphatab-exception'],
        [named + 'TinkleBellHat.1 |', 'alphatab-exception'],
      ],
      valid: [named + 'SnareHit.1 |'],
    },
  ];

  it.each(claims)('$says', (claim) => {
    prove(guide, claim);
  });

  it('the numbers the guide calls drums are exactly those alphaTab reads, and every other number makes it fail', () => {
    expect(guide).toContain('Only these numbers are drums: 29 to 31, 33 to 87, 91 to 120 and 122 to 127. Any other number makes alphaTab fail on the whole score, and alphatex_validate then reports alphatab-exception.');
    const isDrum = (number: number) => (number >= 29 && number <= 31) || (number >= 33 && number <= 87) || (number >= 91 && number <= 120) || (number >= 122 && number <= 127);
    for (let number = 0; number <= 140; number++) {
      const alphatex = drums + ':1 ' + number + ' |';
      const report = checked(alphatex);
      if (isDrum(number)) expect([report.valid, report.warningCount, drumsOf(scoreOf(alphatex))], alphatex).toEqual([true, 0, [number]]);
      else expect([report.stage, report.errors.map((problem) => problem.id)], alphatex).toEqual(['exception', ['alphatab-exception']]);
    }
    expect(acceptedDrumRanges()).toBe('29 to 31, 33 to 87, 91 to 120 and 122 to 127');
    // Every number that is a drum has a name, and no name stands for another number.
    expect([...new Set(names.map((drum) => drum.number))].every(isDrum)).toBe(true);
    expect(new Set(names.map((drum) => drum.number)).size).toBe(94);
  });

  it('the table of the drum kit gives every drum the number that alphaTab knows under that name', () => {
    const kit = rowsOf(guide).filter(([number = '']) => /^\d/.test(number));
    expect(kit).toEqual([
      ['35, 36', 'kick'],
      ['38', 'snare'],
      ['37', 'side stick'],
      ['91', 'rim shot'],
      ['42', 'hi-hat, closed'],
      ['46', 'hi-hat, open'],
      ['92', 'hi-hat, half open'],
      ['44', 'hi-hat, pedal'],
      ['49', 'crash, high'],
      ['57', 'crash, medium'],
      ['51', 'ride'],
      ['53', 'ride bell'],
      ['52', 'china'],
      ['55', 'splash'],
      ['48, 47, 45, 43', 'toms: high, mid, low, very low'],
      ['50, 41', 'floor toms: high, low'],
      ['56', 'cowbell'],
      ['54', 'tambourine'],
      ['39', 'hand clap'],
    ]);
    const numbers = kit.flatMap(([cell = '']) => cell.split(', ').map(Number));
    expect(numbers.map((number) => namesOf(number).at(-1))).toEqual([
      'kickhit',
      'kickhit2',
      'snarehit',
      'snaresidestick',
      'snarerimshot',
      'hihatclosed',
      'hihatopen',
      'hihathalf',
      'pedalhihathit',
      'crashhighhit',
      'crashmediumhit',
      'ridemiddle',
      'ridebell',
      'chinahit',
      'splashhit',
      'hightomhit',
      'midtomhit',
      'lowtomhit',
      'verylowtomhit',
      'highfloortomhit',
      'lowfloortomhit',
      'cowbellmediumhit',
      'tambourinehit',
      'handclaphit',
    ]);
  });

  it('lists every drum name of the parser, by number', () => {
    expect(guide).toContain('Every number with its names. These are read from alphaTab\'s parser, and each one is accepted:\n\n' + drumList(names) + '\n');
  });

  it('UPGRADE GUARD: the table of drums in alphaTab\'s own entry disagrees with its parser', () => {
    const entry = documentation.staffMetaData.get(t`\articulation`);
    const table = [...(entry?.longDescription || '').matchAll(/^\| `(?<number>\d+)` \| `[^`]*` \| `(?<name>[^`]*)` \|$/gm)].map((row) => ({ number: Number(row.groups?.['number']), name: (row.groups?.['name'] || '').toLowerCase() }));
    const unknown = table.filter((row) => !names.some((drum) => drum.name === row.name));
    const misnumbered = table.filter((row) => names.some((drum) => drum.name === row.name && drum.number !== row.number));
    // 95 rows; 2 of their names are unknown to the parser, and 8 stand beside another number than the parser gives them.
    expect([table.length, unknown.length, misnumbered.length]).toEqual([95, 2, 8]);
  });

  it('no inline code stands in the guide that a proof has not run through alphaTab', () => {
    expect(unprovenSpans(guide, claims, [])).toEqual([]);
  });
});

describe('instruments', () => {
  const guide = guideText('instruments');
  const names = [...instrumentNames()];
  const program = (score: Parameters<Read>[0]) => score.tracks[0]?.playbackInfo.program;
  const sound = (name: string | number, notes = 'C4.1 |') => t`\track ("A") { instrument `+ name + ' } ' + notes;

  const claims: readonly Claim[] = [
    {
      says: 'The sound of a track is set in the braces of `\\track`, by name or by number:',
      facts: [
        [
          examplesOf(guide)[0] || '',
          (score) => score.tracks.map((track) => [track.name, track.playbackInfo.program, track.staves[0]?.isPercussion]),
          [['Lead', 30, false], ['Keys', 4, false], ['Drums', 0, true]],
        ],
      ],
    },
    {
      says: 'A name is one of the 128 below, written as listed. Letter case is ignored: `DistortionGuitar` is `distortionguitar`.',
      valid: [sound('DistortionGuitar'), sound('distortionguitar')],
      facts: [
        [sound('DistortionGuitar'), program, 30],
        [sound('distortionguitar'), program, 30],
      ],
    },
    {
      says: 'A number is 0 to 127, as in General MIDI counted from 0. A number above 127 is an error.',
      valid: [sound(0), sound(127)],
      problems: [[sound(128), 'AT211']],
      facts: [
        [sound(0), program, 0],
        [sound(127), program, 127],
      ],
    },
    {
      says: '`percussion` makes the track a drum track. See the topic percussion.',
      valid: [sound('percussion', ':4 36 38 36 38 |')],
      facts: [[sound('percussion', ':4 36 38 36 38 |'), (score) => [staffOf(score).isPercussion, drumsOf(score)], [true, [36, 38, 36, 38]]]],
    },
    {
      says: 'A track without `instrument` is a steel-string guitar, number 25.',
      valid: [t`\track ("A") 3.3.1 |`],
      facts: [
        [t`\track ("A") 3.3.1 |`, (score) => [program(score), staffOf(score).tuning], [25, standardGuitar]],
        ['3.3.1 |', () => names[25], 'acousticguitarsteel'],
      ],
    },
    {
      says: 'To change the sound within a track, put the beat effect on the first beat that has the new sound: `3.3.4{instrument overdrivenguitar}`.',
      valid: ['3.3.4 5.3.4 3.3.4{instrument overdrivenguitar} 5.3.4 |'],
      // alphaTab's number for a change of instrument is 2, and 29 is the overdriven guitar. The first beat names the sound the track starts with.
      facts: [
        ['3.3.4 5.3.4 3.3.4{instrument overdrivenguitar} 5.3.4 |', (score) => beatsOf(score).map((beat) => beat.automations.map((change) => [change.type, change.value])), [[[2, 25]], [], [[2, 29]], []]],
        ['3.3.1 |', () => names[29], 'overdrivenguitar'],
      ],
    },
    {
      says: 'alphaTab does not report an unknown name. It plays the track as a piano (number 0), and the staff then has no strings, so every fretted note is an error. alphatex_validate warns with instrument-unknown and proposes names.',
      problems: [
        [sound('guitar'), 'instrument-unknown', 'Nearest valid names: '],
        [sound('guitar', '3.3.2 5.3.2 |'), 'AT208'],
      ],
      facts: [[sound('guitar'), program, 0]],
    },
    {
      says: '`\\tuning` after `\\track` gives any staff the strings you name, from string 1 on: `\\tuning (A4 E4 C4 G4)` for a ukulele.',
      valid: [t`\track ("A") { instrument acousticgrandpiano } \tuning (A4 E4 C4 G4) 0.1.4 0.2 0.3 0.4 |`],
      facts: [[t`\track ("A") { instrument acousticgrandpiano } \tuning (A4 E4 C4 G4) 0.1.4 0.2 0.3 0.4 |`, (score) => [staffOf(score).tuning, pitchesOf(score)], [[69, 64, 60, 67], [69, 64, 60, 67]]]],
    },
  ];

  it.each(claims)('$says', (claim) => {
    prove(guide, claim);
  });

  it('alphaTab itself says nothing about an unknown name', () => {
    expect(parse(sound('guitar')).diagnostics).toEqual([]);
  });

  it('lists the 128 names with their numbers, and every one of them sets that number without a warning', () => {
    expect(names).toHaveLength(128);
    expect(guide).toContain('Each number with its name:\n\n' + instrumentList(names));
    names.forEach((name, number) => {
      expectClean(sound(name));
      expect(program(scoreOf(sound(name))), name).toBe(number);
    });
  });

  it('every name the guide calls unknown is unknown, and every name it gives instead is one of the 128 or percussion', () => {
    const rows = rowsOf(guide).filter(([first = '']) => first.startsWith('`'));
    const unknown = rows.flatMap(([cell = '']) => spansOf(cell));
    const instead = rows.flatMap(([, cell = '']) => spansOf(cell));
    expect(unknown).toEqual(['piano', 'grandpiano', 'guitar', 'acousticguitar', 'steelguitar', 'nylonguitar', 'electricguitar', 'bass', 'bassguitar', 'electricbass', 'drums', 'drumkit', 'strings', 'violins', 'organ', 'sax', 'synth']);
    for (const name of unknown) expect(all(checked(sound(name))).map((problem) => problem.id), name).toEqual(['instrument-unknown']);
    expect(instead.length).toBeGreaterThanOrEqual(rows.length);
    for (const name of instead) {
      expect([...names, 'percussion'], name).toContain(name);
      expectClean(sound(name, name === 'percussion' ? ':1 36 |' : 'C4.1 |'));
    }
  });

  it('gives strings to the sounds the guide names, the strings it names, and to no other sound', () => {
    for (const words of [
      '24 to 31 (the guitars) and 15: six strings, E4 B3 G3 D3 A2 E2 from string 1 on.',
      '32 to 39 (the basses) and 43: four strings, G2 D2 A1 E1. 32 to 39 also get the bass clef.',
      '40 to 42, 44, 45, 48 to 51, 105 to 107 and 110 get strings of their own.',
      'Every other sound has no strings. Write pitched notes for it.',
    ])
      expect(guide).toContain(words);
    const guitars = [15, 24, 25, 26, 27, 28, 29, 30, 31];
    const basses = [32, 33, 34, 35, 36, 37, 38, 39, 43];
    const others = [40, 41, 42, 44, 45, 48, 49, 50, 51, 105, 106, 107, 110];
    for (let number = 0; number < 128; number++) {
      const fretted = parse(sound(number, '1.1.1 |'));
      const tuning = fretted.score?.tracks[0]?.staves[0]?.tuning;
      if (guitars.includes(number)) expect(tuning, String(number)).toEqual(standardGuitar);
      else if (basses.includes(number)) expect(tuning, String(number)).toEqual(standardBass);
      else if (others.includes(number)) expect([tuning?.length, tuning?.join() === standardGuitar.join(), tuning?.join() === standardBass.join()], String(number)).toEqual([expect.any(Number), false, false]);
      else expect([Boolean(fretted.score), fretted.diagnostics.map((found) => found.code)], String(number)).toEqual([false, [208]]);
      // The clef of a staff with a pitched note.
      const clefOf = scoreOf(sound(number)).tracks[0]?.staves[0]?.bars[0]?.clef;
      expect(clefOf, String(number)).toBe(number >= 32 && number <= 39 ? clef.F4 : clef.G2);
    }
  });

  it('no inline code stands in the guide that a proof has not run through alphaTab', () => {
    const tabled = rowsOf(guide).flatMap((row) => row.flatMap((cell) => spansOf(cell)));
    expect(unprovenSpans(guide, claims, [...tabled, 'instrument', 'percussion'])).toEqual([]);
  });
});

describe('examples', () => {
  const guide = guideText('examples');
  const [riff = '', waltz = '', piano = '', kit = '', band = '', song = '', endings = '', triplets = ''] = examplesOf(guide);

  const claims: readonly Claim[] = [
    {
      says: 'Palm mute `{pm}`, hammer-on `{h}`, slide `{sl}`, bend `{b (0 4)}` and vibrato `{v}` are note effects, so they stand before the duration.',
      valid: ['3.3{pm}.4 3.3{h}.4 5.3{sl}.4 7.3{b (0 4)}.8 7.3{v}.8 |'],
      problems: [
        ['3.3.4{pm} r.4 r.2 |', 'AT205'],
        ['3.3.4{h} r.4 r.2 |', 'AT205'],
        ['3.3.4{sl} r.4 r.2 |', 'AT205'],
        ['3.3.4{b (0 4)} r.4 r.2 |', 'AT212'],      ],
      facts: [
        [
          riff,
          (score) => {
            const notes = notesOf(score);
            return {
              program: score.tracks[0]?.playbackInfo.program,
              shown: [staffOf(score).showStandardNotation, staffOf(score).showTablature],
              repeat: score.masterBars.map((bar) => [bar.isRepeatStart, bar.repeatCount]),
              muted: notes.filter((note) => note.isPalmMute).length,
              hammered: notes.filter((note) => note.isHammerPullOrigin).length,
              slid: notes.filter((note) => note.slideOutType > 0).length,
              bent: notes.filter((note) => note.hasBend).length,
              shaken: notes.filter((note) => note.vibrato > 0).length,
            };
          },
          { program: 30, shown: [false, true], repeat: [[true, 0], [false, 0], [false, 2]], muted: 9, hammered: 1, slid: 1, bent: 1, shaken: 1 },
        ],
      ],
    },
    {
      says: '## Melody with a pickup, a key signature and ties',
      facts: [
        [
          waltz,
          (score) => ({
            program: score.tracks[0]?.playbackInfo.program,
            signatures: [...new Set(signaturesOf(score))],
            pickup: score.masterBars.map((bar) => bar.isAnacrusis),
            key: staffOf(score).bars.map((bar) => bar.keySignature),
            ties: notesOf(score).filter((note) => note.isTieDestination).map((note) => note.realValue),
            pitches: pitchesOf(score).slice(0, 3),
          }),
          // One sharp is the key of G. D4, G4 and B4 are 62, 67 and 71; the tied note is D5.
          { program: 40, signatures: ['3/4'], pickup: [true, false, false, false, false], key: [1, 1, 1, 1, 1], ties: [74], pitches: [62, 67, 71] },
        ],
      ],
    },
    {
      says: 'The key signature and the clef are written for each staff.',
      facts: [
        [piano, (score) => score.tracks[0]?.staves.map((staff) => [staff.bars[0]?.clef, staff.bars[0]?.keySignature, staff.bars.length]), [[clef.G2, -1, 4], [clef.F4, -1, 4]]],
        // A staff that does not write the key signature does not have it.
        [t`\track ("A") \staff \ks (F) C4.1 | \staff C3.1 |`, (score) => score.tracks[0]?.staves.map((staff) => staff.bars[0]?.keySignature), [-1, 0]],
      ],
    },
    {
      says: '## Drums',
      facts: [[kit, (score) => [staffOf(score).isPercussion, staffOf(score).bars[0]?.clef, [...new Set(drumsOf(score))].sort((a = 0, b = 0) => a - b)], [true, clef.neutral, [36, 38, 42, 45, 46, 47, 48, 49]]]],
    },
    {
      says: 'Each track writes the same number of bars. The section mark and the tempo stand in the first track.',
      facts: [
        [
          band,
          (score) => ({
            tracks: score.tracks.map((track) => [track.name, track.playbackInfo.program, track.staves[0]?.isPercussion, track.staves[0]?.bars.length]),
            strings: [staffOf(score, 0).tuning, staffOf(score, 1).tuning],
            section: score.masterBars.map((bar) => bar.section?.text),
            tempo: score.tempo,
            bass: pitchesOf(score, 1),
          }),
          // The bass plays C2 and A1, then G1 and F#1.
          { tracks: [['Guitar', 27, false, 2], ['Bass', 33, false, 2], ['Drums', 0, true, 2]], strings: [standardGuitar, standardBass], section: ['Verse', undefined], tempo: 100, bass: [36, 36, 33, 33, 36, 31, 31, 31, 30, 31] },
        ],
      ],
    },
    {
      says: '`{ch "C"}` writes a chord name over its beat. `\\lyrics` is a staff tag: its syllables go to the notes in order, and a rest takes none.',
      valid: [t`\lyrics ("one two") C4.4{ch "C"} r.4 C4.2 |`],
      facts: [
        [t`\lyrics ("one two") C4.4{ch "C"} r.4 C4.2 |`, (score) => beatsOf(score).map((beat) => [beat.chord?.name, beat.lyrics]), [['C', ['one']], [undefined, null], [undefined, ['two']]]],
        [song, (score) => beatsOf(score).map((beat) => beat.lyrics?.join()), ['Row,', 'row,', 'row', 'your', 'boat,', 'gent-', 'ly', 'down', 'the', 'stream']],
        [song, (score) => beatsOf(score).flatMap((beat) => beat.chord?.name || []), ['C', 'G', 'C']],
        [song, (score) => [score.tracks[0]?.playbackInfo.program, [...new Set(signaturesOf(score))]], [52, ['6/8']]],
      ],
    },
    {
      says: '`\\ae (1)` marks the bar played the first time through, `\\ae (2)` the bar played the second time.',
      // alphaTab keeps the endings of a bar as bits: 1 is the first time through, 2 the second.
      facts: [[endings, (score) => score.masterBars.map((bar) => [bar.isRepeatStart, bar.repeatCount, bar.alternateEndings]), [[true, 0, 0], [false, 2, 1], [false, 0, 2]]]],
    },
    {
      says: '## Triplets, dotted notes and a time signature change',
      facts: [
        [
          triplets,
          (score) => ({ program: score.tracks[0]?.playbackInfo.program, signatures: signaturesOf(score), tuplets: beatsOf(score).filter((beat) => beat.tupletNumerator === 3).length, dotted: beatsOf(score).filter((beat) => beat.dots === 1).length }),
          { program: 73, signatures: ['4/4', '3/4', '4/4'], tuplets: 6, dotted: 2 },
        ],
      ],
    },
  ];

  it.each(claims)('$says', (claim) => {
    prove(guide, claim);
  });

  it('has the kinds of score its heading promises', () => {
    expect(guide.split('\n').filter((line) => line.startsWith('## '))).toHaveLength(8);
    expect(examplesOf(guide)).toHaveLength(8);
  });

  it('no inline code stands in the guide that a proof has not run through alphaTab', () => {
    expect(unprovenSpans(guide, claims, [])).toEqual([]);
  });
});
