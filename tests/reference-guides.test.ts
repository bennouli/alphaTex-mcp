import * as alphaTab from '@coderline/alphatab';
import { documentation } from '@coderline/alphatab-language-server';
import { describe, expect, it } from 'vitest';
import { instrumentNames } from '#dist/engine/check/instruments.js';
import { parse } from '#dist/engine/parse.js';
import { referenceIndex, referenceText } from '#dist/engine/reference/answer.js';
import { acceptedDrumRanges, drumList, drumNames } from '#dist/engine/reference/drums.js';
import { entryText } from '#dist/engine/reference/format.js';
import { instrumentList } from '#dist/engine/reference/own.js';
import { searchEntries } from '#dist/engine/reference/lookup.js';
import { layoutParts } from '#dist/engine/render/layout.js';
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

/** What alphaTab draws for a score, as SVG. Two texts that give the same picture give the same SVG. */
function drawingOf(alphatex: string): string {
  const score = scoreOf(alphatex);
  return layoutParts(score, { trackIndexes: [0], startBar: 1, barCount: score.masterBars.length }).map((part) => part.svg).join('');
}

/** When the strokes sound, in ticks of 960 to a quarter. */
function strokesOf(score: alphaTab.model.Score): number[] {
  const file = new alphaTab.midi.MidiFile();
  const settings = new alphaTab.Settings();
  new alphaTab.midi.MidiFileGenerator(score, settings, new alphaTab.midi.AlphaSynthMidiFileHandler(file)).generate();
  return file.events.filter((event) => event.type === alphaTab.midi.MidiEventType.NoteOn).map((event) => event.tick);
}

/** Where a drum stands: 0 is the top line of the staff, 8 the bottom line, and every step down adds 1. */
function placeOf(drum: number): number {
  const track = scoreOf(drums + ':1 ' + drum + ' |').tracks[0];
  return track?.percussionArticulations.find((articulation) => articulation.id === drum)?.staffLine ?? NaN;
}

/** The cells of the rows of the tables of a guide, without the heading rows. */
function rowsOf(guide: string): string[][] {
  const rows = guide.split('\n').filter((line) => line.startsWith('| ') && !line.startsWith('|---'));
  return rows.map((row) => row.split('|').slice(1, -1).map((cell) => cell.trim()));
}

describe('every guide', () => {
  /** A guide with fewer examples than this has lost some. */
  const fewest: Record<string, number> = { basics: 4, durations: 7, percussion: 8, instruments: 2, examples: 8 };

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

  it.each(guideTopics.filter((topic) => topic !== 'basics'))('%s: comes whole in one reply together with the basics', (topic) => {
    const text = referenceText({ kind: 'topics', topics: ['basics', topic], search: null });
    expect(text).toContain(guideText('basics'));
    expect(text).toContain(guideText(topic));
    expect(text).not.toContain('Not shown');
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
      says: 'A drum number takes no dot and duration: `36.4` is fret 36 on string 4. Use `:4 36`, or a chord of one: `(36).4`. A drum name takes one: `SnareHit.4`.',
      valid: [drums + ':4 36 (36).4 r.2 |', named + 'SnareHit.4 r.4 r.2 |'],
      problems: [[drums + '36.4 r.4 r.2 |', 'AT218']],
      facts: [
        ['36.4 r.4 r.2 |', (score) => [notesOf(score)[0]?.fret, pitchesOf(score)[0]], [36, 86]],
        [drums + ':4 36 (36).4 r.2 |', (score) => [drumsOf(score), beatsOf(score).map((beat) => beat.duration)], [[36, 36], [4, 4, 2]]],
        [named + 'SnareHit.4 r.4 r.2 |', (score) => [drumsOf(score), beatsOf(score).map((beat) => beat.duration)], [[38], [4, 4, 2]]],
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
      says: 'With `\\articulation (defaults)` before the first note, a drum can also be written by name. A name ignores letter case and takes a dot and duration: `SnareHit.4`. Names and numbers mix: `(KickHit2 42).8`.',
      valid: [named + 'SnareHit.4 snarehit.4 SNAREHIT.4 (KickHit2 42).8 r.8 |'],
      facts: [[named + 'SnareHit.4 snarehit.4 SNAREHIT.4 (KickHit2 42).8 r.8 |', (score) => [drumsOf(score), beatsOf(score).map((beat) => beat.duration)], [[38, 38, 38, 36, 42], [4, 4, 4, 8, 8]]]],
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
    {
      says: '`\\hideDynamics` among the score tags takes it away. It hides every dynamic mark, so leave it out of a score that has some.',
      valid: [t`\hideDynamics ` + drums + ':4 38{dy p} 38 38 38{dy f} |'],
      facts: [[t`\hideDynamics ` + drums + ':1 38 |', (score) => score.stylesheet.hideDynamics, true]],
    },
    {
      says: 'A fill down five toms is `50 48 47 45 43`. 45 and 41 look the same on the staff, so use only one of them in a score.',
      valid: [drums + ':16 50 48 47 45 43 r r r :2 r |'],
    },
    {
      says: 'and say in `\\subtitle` which stands for what',
      valid: [t`\subtitle ("48 = open tone, 37 = slap") ` + drums + ':4 48 45 37 48 |'],
    },
    {
      says: '`tp` writes the slashes: `38{tp 1}` has one, `38{tp 2}` two, `38{tp 3}` three.',
      valid: [drums + ':4 38{tp 1} 38{tp 2} 38{tp 3} 38 |'],
      facts: [[drums + ':4 38{tp 1} 38{tp 2} 38{tp 3} 38 |', (score) => beatsOf(score).map((beat) => beat.tremoloPicking?.marks), [1, 2, 3, undefined]]],
    },
    {
      says: 'the slash makes it two strokes, RR or LL. The roll ends with a single stroke without a slash, mostly accented. Eighths with a slash are played as sixteenths, sixteenths with a slash as thirty-seconds.',
      facts: [
        [drums + ':8 38{tp 1} r :4 r :2 r |', strokesOf, [0, 240]],
        [drums + ':16 38{tp 1} r r r :4 r :2 r |', strokesOf, [0, 120]],
      ],
    },
    {
      says: '`38{tp (3 buzzRoll)}` draws a z on the stem. With 0 instead of 3 it is drawn the same but makes no sound.',
      valid: [drums + ':1 38{tp (3 buzzRoll)} |'],
      facts: [
        [drums + ':4 38{tp (3 buzzRoll)} r r r |', (score) => [beatsOf(score)[0]?.tremoloPicking?.style, strokesOf(score).length], [alphaTab.model.TremoloPickingStyle.BuzzRoll, 8]],
        [drums + ':4 38{tp (0 buzzRoll)} r r r |', strokesOf, []],
      ],
    },
    {
      says: 'a half or whole note with three slashes, `:2 38{tp 3}`. Tie it to go on over a bar line, with the slashes on both notes: `38{t tp 3}`.',
      valid: [drums + ':2 r :2 38{tp 3} | :2 38{t tp 3} r |'],
      facts: [[drums + ':2 r :2 38{tp 3} | :2 38{t tp 3} r |', (score) => [notesOf(score)[1]?.isTieDestination, beatsOf(score)[2]?.tremoloPicking?.marks], [true, 3]]],
    },
    {
      says: 'Grace notes, `{gr}`, stand before the main note and take no time in the bar: do not count them.',
      valid: [drums + ':4 38{gr} 38 38 38 38 |'],
    },
    {
      says: 'Flam: one grace note, `:4 38{gr} 38`. Drag: two, `38{gr} 38{gr} 38`. Ruff of four strokes: three.',
      valid: [drums + ':4 38{gr} 38 38{gr} 38{gr} 38 38{gr} 38{gr} 38{gr} 38 r |'],
      facts: [[drums + ':4 38{gr} 38 38{gr} 38{gr} 38 38{gr} 38{gr} 38{gr} 38 r |', (score) => beatsOf(score).map((beat) => beat.graceType !== alphaTab.model.GraceType.None), [true, false, true, true, false, true, true, true, false, false]]],
    },
    {
      says: 'The main note may be a chord: `38{gr} (36 38 49)`.',
      valid: [drums + ':4 38{gr} (36 38 49) r r r |'],
    },
    {
      says: 'write the grace note ahead of the `{tu 3}`: `:8 38{gr} :8{tu 3} 38 38 38`. A grace note inside the tuplet breaks its bracket.',
      valid: [drums + ':8 38{gr} :8{tu 3} 38 38 38 :4 r :2 r |'],
      // A grace note that is part of the tuplet stands in a bracket of its own and splits that of the notes.
      facts: [
        [drums + ':8 38{gr} :8{tu 3} 38 38 38 :4 r :2 r |', (score) => beatsOf(score).slice(0, 4).map((beat) => beat.tupletNumerator), [-1, 3, 3, 3]],
        [drums + ':8{tu 3} 38{gr} 38 38 38 :4 r :2 r |', (score) => beatsOf(score).slice(0, 4).map((beat) => beat.tupletNumerator), [3, 3, 3, 3]],
      ],
    },
    {
      says: 'Sticking goes under the notes with `{lyrics "R"}` on each beat. Text with `{txt "R"}` stands above the staff, where it meets section names and accents. Counting works the same way: `:16 38{lyrics "1"} 38{lyrics "e"} 38{lyrics "+"} 38{lyrics "a"}`.',
      valid: [drums + ':4 38{lyrics "R"} 38{txt "R"} 38 :16 38{lyrics "1"} 38{lyrics "e"} 38{lyrics "+"} 38{lyrics "a"} |'],
      facts: [[drums + ':4 38{lyrics "R"} 38{txt "R"} r r |', (score) => [beatsOf(score)[0]?.lyrics, beatsOf(score)[1]?.text], [['R'], 'R']]],
    },
    {
      says: 'The tag `\\lyrics ("R L R R L R L L")` deals out one word per beat. A grace note takes a word too, a rest none.',
      valid: [drums + t`\lyrics ("R L R R L R L L") :8 38*8 |`],
      facts: [[drums + t`\lyrics ("l R L R") :4 38{gr} 38 r 38 38 |`, (score) => beatsOf(score).map((beat) => beat.lyrics?.[0] ?? null), ['l', 'R', null, 'L', 'R']]],
    },
    {
      says: 'A crescendo is `{cre}` on every beat it covers, a decrescendo `{dec}`. On one beat alone it is a tiny hairpin. Write the dynamics at both ends: `38{dy p cre} 38{cre} 38{cre} 38{dy f}`.',
      valid: [drums + ':4 38{dy p cre} 38{cre} 38{cre} 38{dy f} | 38{dec} 38{dec} 38{dec} 38{dy p} |'],
      facts: [[drums + ':4 38{dy p cre} 38 38 38 |', (score) => beatsOf(score).map((beat) => beat.crescendo !== alphaTab.model.CrescendoType.None), [true, false, false, false]]],
    },
    {
      says: '`{hac}` is a stronger accent than `{ac}`. In a chord the ghost note and the accent stand at their drum: `(38{g} 42)`.',
      valid: [drums + ':4 38{hac} 38{ac} (38{g} 42) (38{ac} 42) |'],
      facts: [[drums + ':4 38{hac} 38{ac} r r |', (score) => notesOf(score).map((note) => note.accentuated), [alphaTab.model.AccentuationType.Heavy, alphaTab.model.AccentuationType.Normal]]],
    },
    {
      says: 'write a note up to the next one instead of a short note and rests: `:4 36 38`, not `:8 36 r 38 r`. Within a beat `:8 38{d} :16 38`, not `:16 38 r r 38`. Do not fill a grid of sixteenths with rests: hi-hat eighths stay eighths, and only the beat with a stroke in between is split, `:8 42 42 :16 42 38 :8 42`.',
      valid: [drums + ':8 42 42 :16 42 38 :8 42 :2 r |'],
      facts: [
        [drums + ':4 36 38 r r | :8 36 r 38 r :2 r |', strokesOf, [0, 960, 3840, 4800]],
        [drums + ':8 38{d} :16 38 :4 r :2 r | :16 38 r r 38 :4 r :2 r |', strokesOf, [0, 720, 3840, 4560]],
      ],
    },
    {
      says: 'Combine rests: `:4 r`, not `:8 r r`.',
      valid: [drums + ':4 r :8 r r :2 38 |'],
    },
    {
      says: 'put `\\tf (triplet8th)` at the start of the bar. alphaTab prints the swing sign and plays the eighths long and short. It holds until `\\tf (none)`. `\\tf (triplet16th)` swings sixteenths.',
      valid: [drums + t`\tf (triplet8th) :8 42*8 | 42*8 | \tf (none) 42*8 | \tf (triplet16th) :16 42*16 |`],
      facts: [
        [drums + t`\tf (triplet8th) :8 42 42 :4 r :2 r | :8 42 42 :4 r :2 r | \tf (none) :8 42 42 :4 r :2 r |`, strokesOf, [0, 640, 3840, 4480, 7680, 8160]],
        [drums + t`\tf (triplet16th) :16 42 42 :8 r :4 r :2 r |`, strokesOf, [0, 320]],
      ],
    },
    {
      says: 'When it is silent, write `:4{tu 3} 51 :8{tu 3} 51` and not a rest in the middle.',
      valid: [drums + ':4{tu 3} 51 :8{tu 3} 51 :4 r :2 r |'],
      facts: [[drums + ':4{tu 3} 51 :8{tu 3} 51 :4 r :2 r | :8{tu 3} 51 r 51 :4 r :2 r |', strokesOf, [0, 640, 3840, 4480]]],
    },
    {
      says: 'One voice is enough while the kick falls together with the hands or fills their gaps: `:8 (36 42) 42 (38 42) 42`.',
      valid: [drums + ':8 (36 42) 42 (38 42) 42 (36 42) 42 (38 42) 42 |'],
    },
    {
      says: 'The first `\\voice` holds the hands with stems up, the second `\\voice` the feet, 36 and 44, with stems down.',
      valid: [drums + t`\voice :8 51*8 | \voice :4 36 44 36 44 |`],
      facts: [[drums + t`\voice :8 51*8 | \voice :4 36 44 36 44 |`, (score) => [beatsOf(score).length, beatsOf(score, 0, 0, 1).length], [8, 4]]],
    },
    {
      says: 'Give rests of the feet a place below the hands: `r{restDisplayPitch D4}`.',
      valid: [drums + t`\voice :8 51*8 | \voice :4 r{restDisplayPitch D4} 44 r{restDisplayPitch D4} 44 |`],
    },
    {
      says: '`\\beaming (8 2 2 3)` after `\\ts (7 8)` groups the eighths 2+2+3.',
      valid: [drums + t`\ts (7 8) \beaming (8 2 2 3) :8 42*7 |`],
      facts: [[drums + t`\ts (7 8) \beaming (8 2 2 3) :8 42*7 |`, (score) => score.masterBars[0]?.beamingRules?.groups.get(8), [2, 2, 3]]],
    },
    {
      says: 'A bar that repeats the one before it is `\\simile (simple) |`, with no notes in it. alphaTab draws the repeat sign and plays the bar again. For a passage use `\\ro` and `\\rc (2)`.',
      valid: [drums + t`\ro :4 36 38 36 38 | \simile (simple) | \rc (2) 36 38 36 38 |`],
      facts: [[drums + t`:4 36 r r 38 | \simile (simple) | r.1 |`, strokesOf, [0, 2880, 3840, 6720]]],
    },
    {
      says: '`\\staffDisplay (score) { clefVisibility false tsVisibility false barNumber hide }` before the first bar and `\\barLineRight (none)` in every bar. The pattern is still a bar, so give it a `\\ts` that it fills',
      valid: [drums + t`\staffDisplay (score) { clefVisibility false tsVisibility false barNumber hide } \ts (2 4) \barLineRight (none) :4 38 38 | \barLineRight (none) 38 38 |`],
      problems: [[drums + t`\ts (2 4) \barLineRight (none) :4 38 38 38 |`, 'bar-too-long']],
    },
    {
      says: 'Two names mislead: `KickHit` is 35, the lower kick, and `KickHit2` is 36. `HighFloorTomHit` is 50, the highest tom and no floor tom.',
      valid: [named + 'KickHit.4 KickHit2.4 HighFloorTomHit.2 |'],
      facts: [[named + 'KickHit.4 KickHit2.4 HighFloorTomHit.2 |', drumsOf, [35, 36, 50]]],
    },
  ];

  it.each(claims)('$says', (claim) => {
    prove(guide, claim);
  });

  it('the drums stand on the staff as the guide says: toms in order, 41 with 45, 35 below 36, hand percussion far off', () => {
    const toms = [50, 48, 47, 45, 43].map(placeOf);
    expect(toms).toEqual([...new Set(toms)].sort((a, b) => a - b));
    expect(placeOf(41)).toBe(placeOf(45));
    expect(placeOf(35)).toBe(placeOf(36) + 1);
    expect([97, 98].map(placeOf)).toEqual([49, 57].map(placeOf));
    // The congas in the order of their distance: the slap and the open tones first.
    expect([110, 63, 64, 62].map(placeOf)).toEqual([110, 63, 64, 62].map(placeOf).sort((a, b) => a - b));
    // Congas, bongos, claves and shaker: more than a ledger line away from the lines, which are 0 to 8.
    for (const drum of [60, 61, 62, 63, 64, 75, 82]) expect(placeOf(drum) < -3 || placeOf(drum) > 10, String(drum)).toBe(true);
  });

  it('the bars of the practice sheet hold the rolls they are named after, as the table counts them', () => {
    const sheet = examplesOf(guide).find((example) => example.includes('17 stroke')) || '';
    const rolls = staffOf(scoreOf(sheet)).bars.map((bar) => {
      const beats = bar.voices[0]?.beats || [];
      const hands = beats.map((beat) => beat.lyrics?.[0] || '');
      const slashed = beats.filter((beat) => beat.tremoloPicking?.marks === 1);
      // The words count the strokes that the slashes stand for, and the hands take turns.
      expect(hands.map((word) => word.length)).toEqual(beats.map((beat) => (slashed.includes(beat) ? 2 : 1)));
      expect(hands.every((word, at) => at === 0 || word[0] !== hands[at - 1]?.[0])).toBe(true);
      expect(beats.every((beat) => slashed.includes(beat) !== (beat.notes[0]?.accentuated || 0) > 0)).toBe(true);
      return [bar.masterBar.section?.text, hands.join('').length, slashed.length, beats.length - slashed.length];
    });
    expect(rolls).toEqual([
      ['5 stroke', 5, 2, 1],
      ['6 stroke', 6, 2, 2],
      ['7 stroke', 7, 3, 1],
      ['9 stroke', 9, 4, 1],
      ['10 stroke', 10, 4, 2],
      ['11 stroke', 11, 5, 1],
      ['13 stroke', 13, 6, 1],
      ['15 stroke', 15, 7, 1],
      ['17 stroke', 17, 8, 1],
    ]);
  });

  it('the sheet of rudiments has the sticking of each rudiment, with small letters on the grace notes', () => {
    const sheet = examplesOf(guide).find((example) => example.includes('ratamacue')) || '';
    const rudiments = staffOf(scoreOf(sheet)).bars.map((bar) => {
      const beats = bar.voices[0]?.beats || [];
      for (const beat of beats) expect(beat.graceType !== alphaTab.model.GraceType.None).toBe(/[lr]/.test(beat.lyrics?.[0] || ''));
      return [bar.masterBar.section?.text, beats.map((beat) => (beat.lyrics?.[0] || '') + ((beat.notes[0]?.accentuated || 0) > 0 ? '>' : '')).join('')];
    });
    expect(rudiments).toEqual([
      ['Flam', 'lRrL'],
      ['Flam accent', 'lR>LRrL>RL'],
      ['Flam tap', 'lR>RrL>L'],
      ['Flamacue', 'lRL>RLlR'],
      ['Drag', 'llRrrL'],
      ['Single drag tap', 'llRL>rrLR>'],
      ['Single ratamacue', 'llRLRL>rrLRLR>'],
      ['Single paradiddle', 'R>LRRL>RLL'],
    ]);
  });

  it('a grouping of beams stays in force after a new time signature, and 7/8 is 4+3 without one', () => {
    expect(guide).toContain('alphaTab\'s own grouping is 4+3. The grouping stays in force after a change of the time signature too and then beams the new bars wrongly, so write a new one with the new signature:');
    const seven = (beaming: string) => drawingOf(drums + t`\ts (7 8) ` + beaming + ':8 42*7 |');
    expect(seven('')).toBe(seven(t`\beaming (8 4 3) `));
    expect(seven('')).not.toBe(seven(t`\beaming (8 2 2 3) `));
    const change = (beaming: string) => drawingOf(drums + t`\ts (7 8) \beaming (8 2 2 3) :8 42*7 | \ts (4 4) ` + beaming + '42*8 |');
    expect(change('')).not.toBe(change(t`\beaming (8 2 2 2 2) `));
  });

  it('alphaTab prints a dynamic mark that nobody wrote, and draws the second voice in another colour', () => {
    expect(guide).toContain('alphaTab prints an *f* under the first note even when the score names no dynamics.');
    expect(guide).toContain('alphaTab draws the second voice in grey.');
    expect(drawingOf(drums + ':1 38 |')).toBe(drawingOf(drums + ':1 38{dy f} |'));
    expect(drawingOf(drums + ':1 38 |')).not.toBe(drawingOf(t`\hideDynamics ` + drums + ':1 38 |'));
    const { mainGlyphColor, secondaryGlyphColor } = new alphaTab.Settings().display.resources;
    expect([mainGlyphColor.a, secondaryGlyphColor.a]).toEqual([255, 100]);
  });

  it('a search for the words of a drummer finds the guide', () => {
    for (const word of ['double stroke', 'roll', 'buzz roll', 'press roll', 'flam', 'drag', 'ruff', 'sticking', 'cross-stick', 'choke', 'floor tom', 'swing', 'shuffle', 'crescendo', 'practice sheet', 'bossa nova', 'ratamacue', 'paradiddle', 'rudiment']) {
      expect(searchEntries(referenceIndex(), word).map((entry) => entry.topic), word).toContain('percussion');
    }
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
    const kit = rowsOf(guide).filter(([number = '']) => /^[\d, ]+$/.test(number));
    expect(kit).toEqual([
      ['36', 'kick'],
      ['35', 'second kick, drawn lower than 36'],
      ['38', 'snare'],
      ['37', 'side stick, also called cross-stick'],
      ['91', 'rim shot'],
      ['42', 'hi-hat, closed'],
      ['46', 'hi-hat, open'],
      ['92', 'hi-hat, half open'],
      ['44', 'hi-hat, pedal'],
      ['49', 'crash, high'],
      ['57', 'crash, medium'],
      ['97, 98', 'the same two crashes, choked'],
      ['51', 'ride'],
      ['53', 'ride bell'],
      ['52', 'china'],
      ['55', 'splash'],
      ['50, 48, 47, 45, 43', 'toms, from the highest to the lowest'],
      ['41', 'low floor tom, drawn in the same place as 45'],
      ['56', 'cowbell'],
      ['54', 'tambourine'],
      ['39', 'hand clap'],
    ]);
    const numbers = kit.flatMap(([cell = '']) => cell.split(', ').map(Number));
    expect(numbers.map((number) => namesOf(number).at(-1))).toEqual([
      'kickhit2',
      'kickhit',
      'snarehit',
      'snaresidestick',
      'snarerimshot',
      'hihatclosed',
      'hihatopen',
      'hihathalf',
      'pedalhihathit',
      'crashhighhit',
      'crashmediumhit',
      'crashhighchoke',
      'crashmediumchoke',
      'ridemiddle',
      'ridebell',
      'chinahit',
      'splashhit',
      'highfloortomhit',
      'hightomhit',
      'midtomhit',
      'lowtomhit',
      'verylowtomhit',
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
