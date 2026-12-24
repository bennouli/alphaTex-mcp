import { describe, expect, it } from 'vitest';
import { referenceIndex } from '#dist/engine/reference/answer.js';
import { drumNames } from '#dist/engine/reference/drums.js';
import { basicsText, overviewText } from '#dist/engine/reference/format.js';
import { parse } from '#dist/engine/parse.js';
import { MAX_BASICS_LENGTH, MAX_REFERENCE_LENGTH } from '#dist/limits.js';
import { all, checked } from './support/checked.js';
import { beatsOf, blocksOf, drumsOf, examplesOf, expectClean, guideText, notesOf, pairsOf, pitchesOf, prove, scoreOf, signaturesOf, staffOf, unprovenSpans, type Claim } from './support/content.js';

const t = String.raw;
const basics = guideText('basics');
const standardGuitar = [64, 59, 55, 50, 45, 40];
const standardBass = [43, 38, 33, 28];
/** alphaTab's numbers for the clefs. */
const clef = { neutral: 0, F4: 3, G2: 4 };
const drums = t`\track ("D") { instrument percussion } `;

describe('the basics: size and outline', () => {
  it('stays within the cap, with the line that names the alphaTab version', () => {
    const text = basicsText(referenceIndex());
    expect(text.startsWith('alphaTex reference for alphaTab 1.9.0.\n\n')).toBe(true);
    expect(text.length).toBeLessThanOrEqual(MAX_BASICS_LENGTH);
    expect(MAX_BASICS_LENGTH).toBe(10_000);
  });

  it('together with the list of topics fits into one reply, so that the reply without arguments is never cut', () => {
    expect(overviewText(referenceIndex()).length).toBeLessThanOrEqual(MAX_REFERENCE_LENGTH);
  });

  it('has the eight sections of the specification, in their order', () => {
    expect(basics.split('\n').filter((line) => line.startsWith('## '))).toEqual([
      '## 1. How a score is built',
      '## 2. Notes: three kinds, one kind per staff',
      '## 3. Durations',
      '## 4. Bars',
      '## 5. Rests',
      '## 6. Chords',
      '## 7. Three minimal scores',
      '## 8. The commonest mistakes',
    ]);
  });
});

describe('the basics: examples', () => {
  const examples = examplesOf(basics);

  it('every example is a complete score, valid and without a warning', () => {
    expect(blocksOf(basics).map((block) => block.language)).toEqual(['alphatex', 'alphatex', 'alphatex', 'alphatex']);
    for (const example of examples) expectClean(example);
  });

  const [, guitar = '', piano = '', kit = ''] = examples;

  it('the guitar score is a guitar in standard tuning with fretted notes, shown as notation and tablature', () => {
    const score = scoreOf(guitar);
    const staff = staffOf(score);
    expect(score.tracks.map((track) => [track.name, track.playbackInfo.program, track.staves.length])).toEqual([['Guitar', 25, 1]]);
    expect([staff.tuning, staff.showStandardNotation, staff.showTablature, staff.isPercussion]).toEqual([standardGuitar, true, true, false]);
    expect(notesOf(score).every((note) => note.isStringed)).toBe(true);
    // G B D G, then the chord of C major.
    expect(pitchesOf(score)).toEqual([43, 47, 50, 55, 64, 60, 55, 52, 48]);
    expect(beatsOf(score).map((beat) => beat.isRest)).toEqual([false, false, false, false, false, true]);
  });

  it('the piano score is a piano with pitched notes on two staves, treble and bass clef', () => {
    const score = scoreOf(piano);
    expect(score.tracks.map((track) => [track.name, track.playbackInfo.program, track.staves.length])).toEqual([['Piano', 0, 2]]);
    expect([staffOf(score, 0, 0).bars[0]?.clef, staffOf(score, 0, 1).bars[0]?.clef]).toEqual([clef.G2, clef.F4]);
    expect([staffOf(score, 0, 0).showTablature, staffOf(score, 0, 1).showTablature]).toEqual([false, false]);
    expect([...notesOf(score, 0, 0), ...notesOf(score, 0, 1)].some((note) => note.isStringed || note.isPercussion)).toBe(false);
    expect(pitchesOf(score, 0, 0)).toEqual([60, 64, 67, 72, 60, 64, 67]);
    expect(pitchesOf(score, 0, 1)).toEqual([48, 55, 48]);
  });

  it('the drum score is a percussion staff with the neutral clef, and its numbers are the drums the text names', () => {
    const score = scoreOf(kit);
    const staff = staffOf(score);
    expect([score.tracks[0]?.name, staff.isPercussion, staff.bars[0]?.clef]).toEqual(['Drums', true, clef.neutral]);
    expect(notesOf(score).every((note) => note.isPercussion)).toBe(true);
    expect([...new Set(drumsOf(score))].sort()).toEqual([36, 38, 42, 49]);
    expect(basics).toContain('Drums: kick 36, snare 38, closed hi-hat 42, crash 49.');
    const names = (number: number) => drumNames().filter((drum) => drum.number === number).map((drum) => drum.name);
    expect([names(36), names(38), names(42), names(49)]).toEqual([['kickhit2'], ['snarehit2', 'snarehit'], ['hihatclosed'], ['crashhighhit']]);
  });
});

/** The id of the problem each wrong form raises, in the order of the guide. */
const mistakes = ['AT218', 'AT209', 'AT202', 'bar-too-short', 'instrument-unknown', 'bar-too-short', 'AT301', 'note-swallowed', 'note-swallowed', 'ts-not-applied', 'AT205', 'AT218', 'AT209', 'AT209'];

describe('the basics: mistakes', () => {
  const pairs = pairsOf(basics);

  it('every wrong form raises the problem it stands for, and every right form is valid without a warning', () => {
    expect(pairs).toHaveLength(mistakes.length);
    pairs.forEach(({ wrong, right }, index) => {
      expect(all(checked(wrong)).map((problem) => problem.id), wrong).toContain(mistakes[index]);
      expectClean(right);
    });
  });

  it('a wrong form and its right form differ only in the mistake: they are never the same text', () => {
    for (const { wrong, right } of pairs) expect(wrong).not.toBe(right);
  });

  it('covers the mistakes the research found', () => {
    for (const words of [
      'A fret without a string.',
      'comment.',
      'A markdown fence:',
      'Commas.',
      'for a silent bar.',
      'An instrument name alphaTab does not know.',
      'A bar tag after the first beat',
      'Two arguments without parentheses.',
      'which swallows the note after it.',
      'A time signature change written only in a later track',
      'A note effect after the duration.',
      'A duration on a drum number.',
      'An upper-case',
      'A triplet as a duration.',
    ])
      expect(basics.slice(basics.indexOf('## 8.')), words).toContain(words);
  });
});

const claims: readonly Claim[] = [
  // 1. How a score is built
  {
    says: 'Line breaks and extra spaces mean nothing.',
    valid: ['3.3.4\n3.3.4   3.3.4\n\n3.3.4 |'],
    facts: [['3.3.4\n3.3.4   3.3.4\n\n3.3.4 |', (score) => [score.masterBars.length, beatsOf(score).length], [1, 4]]],
  },
  {
    says: 'Comments are `// to the end of the line` and `/* ... */`.',
    valid: ['3.3.1 | // to the end of the line\n/* ... */ 3.3.1 |'],
    facts: [['3.3.1 | // to the end of the line\n/* ... */ 3.3.1 |', (score) => beatsOf(score).length, 2]],
  },
  {
    says: 'A tag is a backslash, a name and arguments: `\\title ("Song")`, `\\tempo (120)`. Text stands in double quotes.',
    valid: [t`\title ("Song") \tempo (120) 3.3.1 |`],
    facts: [[t`\title ("Song") \tempo (120) 3.3.1 |`, (score) => [score.title, score.tempo], ['Song', 120]]],
  },
  {
    says: 'Arguments always stand in parentheses, one as well as many: `\\ts (3 4)`, `\\tuning (E4 B3 G3 D3 A2 D2)`. alphaTab also reads them bare, but then it can take the note after them for one more argument, and that note is gone.',
    valid: [t`\tempo (120) \ts (3 4) 3.3.2{d} |`, t`\tempo (120) \capo (2) \ks (D) \clef (G2) \rc (2) 3.3.1 |`, t`\tuning (E4 B3 G3 D3 A2 D2) 0.6.1 |`, t`\capo 2 \ks D 3.3.1 |`],
    problems: [
      [t`\ts 3 4 3.3.2{d} |`, 'AT301'],
      [t`\section "Verse" C4 D4 E4 F4 |`, 'note-swallowed', '\\section takes "C4"'],
      [t`\tuning piano C4.4 D4 E4 F4 |`, 'note-swallowed', '\\tuning takes "C4.4'],
    ],
    facts: [[t`\tempo (120) \ts (3 4) 3.3.2{d} |`, (score) => [score.tempo, signaturesOf(score)], [120, ['3/4']]]],
  },
  {
    says: 'Write the score tags first: `\\title`, `\\subtitle`, `\\artist`, `\\tempo`.',
    valid: [t`\title ("Song") \subtitle ("Second line") \artist ("Somebody") \tempo (100) 3.3.1 |`],
    facts: [[t`\title ("Song") \subtitle ("Second line") \artist ("Somebody") \tempo (100) 3.3.1 |`, (score) => [score.subTitle, score.artist], ['Second line', 'Somebody']]],
  },
  {
    says: '`\\track ("Name") { instrument acousticgrandpiano }` starts a track and sets its sound: one of the 128 names in the topic instruments, or a number from 0 to 127. A score without `\\track` is one steel-string guitar.',
    valid: [t`\track ("Name") { instrument acousticgrandpiano } C4.1 |`, t`\track ("Name") { instrument 0 } C4.1 |`, t`\track ("Name") { instrument 127 } C4.1 |`],
    problems: [[t`\track ("Name") { instrument 128 } C4.1 |`, 'AT211']],
    facts: [
      [t`\track ("Name") { instrument acousticgrandpiano } C4.1 |`, (score) => score.tracks.map((track) => [track.name, track.playbackInfo.program]), [['Name', 0]]],
      [t`\track ("Name") { instrument 127 } C4.1 |`, (score) => score.tracks[0]?.playbackInfo.program, 127],
      ['3.3.1 |', (score) => [score.tracks.length, score.tracks[0]?.playbackInfo.program, staffOf(score).tuning], [1, 25, standardGuitar]],
    ],
  },
  {
    says: '`\\staff` starts a staff of the track. A piano has two, one for each hand. `\\staff {score}` shows notation, `\\staff {tabs}` tablature, `\\staff {score tabs}` both.',
    valid: [t`\track ("A") \staff {score} C4.1 | \staff {score} C3.1 |`],
    facts: [
      [t`\track ("A") \staff {score} C4.1 | \staff {score} C3.1 |`, (score) => [score.tracks.length, score.tracks[0]?.staves.length], [1, 2]],
      [t`\staff {score} 3.3.1 |`, (score) => [staffOf(score).showStandardNotation, staffOf(score).showTablature], [true, false]],
      [t`\staff {tabs} 3.3.1 |`, (score) => [staffOf(score).showStandardNotation, staffOf(score).showTablature], [false, true]],
      [t`\staff {score tabs} 3.3.1 |`, (score) => [staffOf(score).showStandardNotation, staffOf(score).showTablature], [true, true]],
    ],
  },
  {
    says: 'Staff tags follow `\\track` or `\\staff`, before the first note: `\\tuning (E4 B3 G3 D3 A2 D2)`, `\\capo (2)`.',
    valid: [t`\track ("A") \tuning (E4 B3 G3 D3 A2 D2) \capo (2) 0.6.1 |`, t`\track ("A") \staff {tabs} \tuning (E4 B3 G3 D3 A2 D2) \capo (2) 0.6.1 |`],
    facts: [[t`\track ("A") \tuning (E4 B3 G3 D3 A2 D2) \capo (2) 0.6.1 |`, (score) => [staffOf(score).tuning, staffOf(score).capo], [[64, 59, 55, 50, 45, 38], 2]]],
  },
  {
    says: 'Bar tags stand at the start of a bar, before its first beat: `\\ts (3 4)`, `\\ks (D)`, `\\tempo (90)`, `\\clef (F4)`, `\\ro`, `\\rc (2)`, `\\ac`, `\\section ("Verse")`.',
    valid: [t`\ts (3 4) \ks (D) \tempo (90) \clef (F4) \section ("Verse") \ac C3.4 | \ro C3.2{d} | \rc (2) C3.2{d} |`],
    facts: [
      [
        t`\ts (3 4) \ks (D) \tempo (90) \clef (F4) \section ("Verse") \ac C3.4 | \ro C3.2{d} | \rc (2) C3.2{d} |`,
        (score) => ({
          signatures: signaturesOf(score),
          key: staffOf(score).bars[0]?.keySignature,
          tempo: score.tempo,
          clef: staffOf(score).bars[0]?.clef,
          section: score.masterBars[0]?.section?.text,
          pickup: score.masterBars.map((bar) => bar.isAnacrusis),
          opens: score.masterBars.map((bar) => bar.isRepeatStart),
          closes: score.masterBars.map((bar) => bar.repeatCount),
        }),
        { signatures: ['3/4', '3/4', '3/4'], key: 2, tempo: 90, clef: clef.F4, section: 'Verse', pickup: [true, false, false], opens: [false, true, false], closes: [0, 0, 2] },
      ],
    ],
  },
  {
    says: 'A bar is beats separated by spaces and ended by `|`. A beat is one note, one chord or one rest.',
    valid: ['3.3.4 (0.1 1.2).4 r.2 | 3.3.1 |'],
    facts: [['3.3.4 (0.1 1.2).4 r.2 | 3.3.1 |', (score) => staffOf(score).bars.map((bar) => bar.voices[0]?.beats.map((beat) => beat.notes.length)), [[1, 2, 0], [1]]]],
  },
  {
    says: 'Each track writes all of its bars, one track after the other. The time signature, the repeats and the pickup of a bar hold for all tracks: write them in the first track.',
    // The second track is only valid because the first track's tags hold for it too.
    valid: [t`\track ("A") \ts (3 4) \ac 3.3.4 | \ro 3.3.2{d} | \rc (2) 3.3.2{d} | \track ("B") 3.3.4 | 3.3.2{d} | 3.3.2{d} |`],
    problems: [[t`\track ("A") 3.3.1 | 3.3.2{d} | 3.3.2{d} | \track ("B") 3.3.1 | \ts (3 4) 3.3.2{d} | 3.3.2{d} |`, 'ts-not-applied']],
    facts: [[t`\track ("A") \ts (3 4) \ac 3.3.4 | \ro 3.3.2{d} | \rc (2) 3.3.2{d} | \track ("B") 3.3.4 | 3.3.2{d} | 3.3.2{d} |`, (score) => [score.tracks.length, score.masterBars.length], [2, 3]]],
  },
  {
    says: 'The order, in a complete score:',
    facts: [
      [
        examplesOf(basics)[0] || '',
        (score) => ({
          title: score.title,
          tempo: score.tempo,
          tracks: score.tracks.map((track) => [track.name, track.playbackInfo.program, track.staves[0]?.tuning]),
          signatures: signaturesOf(score),
        }),
        { title: 'Song', tempo: 120, tracks: [['Guitar', 27, standardGuitar], ['Bass', 33, standardBass]], signatures: ['3/4', '3/4'] },
      ],
    ],
  },
  // 2. Notes
  {
    says: 'Fretted: `fret.string`. `3.6` is fret 3 on string 6. String 1 sounds highest: on a guitar string 6 is the low E and `0.1` the open high E.',
    valid: ['3.6.2 0.1.2 | 0.6.1 |'],
    facts: [['3.6.2 0.1.2 | 0.6.1 |', (score) => [pitchesOf(score), notesOf(score).map((note) => note.fret)], [[43, 64, 40], [3, 0, 0]]]],
  },
  {
    says: 'A dead note is `x.3`, with a lower-case x.',
    valid: ['x.3.1 |'],
    problems: [['X.3.1 |', 'AT209']],
    facts: [['x.3.1 |', (score) => notesOf(score).map((note) => note.isDead), [true]]],
  },
  {
    says: 'Pitched: note name, accidental, octave. `C4` is middle C; `F#3` and `Bb3` carry an accidental. `c4` is the same note as `C4`.',
    valid: [':4 C4 F#3 Bb3 c4 |'],
    facts: [[':4 C4 F#3 Bb3 c4 |', (score) => pitchesOf(score), [60, 54, 58, 60]]],
  },
  {
    says: 'Percussion: a drum number, such as `36` kick, `38` snare, `42` closed hi-hat. Before you write drums, always read the topic percussion too: it has rolls, flams, sticking, toms, swing, and hands and feet. A drum roll is not a row of notes but one note with slashes: `38{tp 1}` is a double stroke, RR or LL.',
    valid: [drums + ':4 36 38 42 r |', drums + ':4 38{tp 1} r r r |'],
    facts: [[drums + ':4 36 38 42 r |', (score) => [staffOf(score).isPercussion, drumsOf(score)], [true, [36, 38, 42]]]],
  },
  {
    says: 'The first note decides the kind of its staff. A note of another kind on the same staff is an error: start another `\\staff` or `\\track` for it.',
    valid: [t`\track ("A") 3.3.1 | \track ("B") C4.1 |`, t`\track ("A") \staff 3.3.1 | \staff C4.1 |`],
    problems: [
      ['3.3.2 C4.2 |', 'AT218'],
      ['C4.2 3.3.2 |', 'AT218'],
      [drums + ':2 36 C4 |', 'AT218'],
    ],
  },
  {
    says: 'Fretted notes need strings. Guitar sounds (24 to 31) have six: E4 B3 G3 D3 A2 E2. Bass sounds (32 to 39) have four: G2 D2 A1 E1. `\\tuning` names other strings, from string 1 on. Most other sounds, a piano for one, have no strings: write pitched notes for them.',
    valid: [t`\tuning (A4 E4 C4 G4) 0.1.1 |`, t`\track ("A") { instrument acousticgrandpiano } C4.1 |`],
    problems: [[t`\track ("A") { instrument acousticgrandpiano } 3.3.1 |`, 'AT208']],
    facts: [
      ...[24, 25, 26, 27, 28, 29, 30, 31].map((program) => [t`\track ("A") { instrument `+ program + ' } 3.3.1 |', (score: Parameters<NonNullable<Claim['facts']>[number][1]>[0]) => staffOf(score).tuning, standardGuitar] as const),
      ...[32, 33, 34, 35, 36, 37, 38, 39].map((program) => [t`\track ("A") { instrument `+ program + ' } 3.3.1 |', (score: Parameters<NonNullable<Claim['facts']>[number][1]>[0]) => staffOf(score).tuning, standardBass] as const),
      [t`\tuning (A4 E4 C4 G4) 0.1.4 0.2.4 0.3.4 0.4.4 |`, (score) => pitchesOf(score), [69, 64, 60, 67]],
      // E4 B3 G3 D3 A2 E2 and G2 D2 A1 E1 are these numbers.
      [':4 E4 B3 G3 D3 | :2 A2 E2 | :4 G2 D2 A1 E1 |', (score) => pitchesOf(score), [...standardGuitar, ...standardBass]],
    ],
  },
  {
    says: 'A note effect stands right after its note, before the duration: `3.3{h}.4` hammer-on or pull-off to the next note, `{sl}` slide, `{b (0 4)}` bend by a whole tone, `{v}` vibrato, `{pm}` palm mute, `{lr}` let ring, `{st}` staccato, `{ac}` accent, `{g}` ghost note, `{t}` tie to the note before.',
    valid: ['3.3{h}.4 5.3{sl}.4 7.3{b (0 4)}.4 7.3{v}.4 | 3.3{pm}.4 3.3{lr}.4 3.3{st}.4 3.3{ac}.4 | 3.3{g}.2 3.3{t}.2 |'],
    problems: [['3.3.4{h} 5.3.4 r.2 |', 'AT205']],
    facts: [
      [
        '3.3{h}.4 5.3{sl}.4 7.3{b (0 4)}.4 7.3{v}.4 | 3.3{pm}.4 3.3{lr}.4 3.3{st}.4 3.3{ac}.4 | 3.3{g}.2 3.3{t}.2 |',
        (score) => {
          const [hammer, slide, bend, vibrato, mute, ring, staccato, accent, ghost, tie] = notesOf(score);
          return [
            hammer?.isHammerPullOrigin,
            (slide?.slideOutType || 0) > 0,
            bend?.bendPoints?.map((point) => point.value),
            (vibrato?.vibrato || 0) > 0,
            mute?.isPalmMute,
            ring?.isLetRing,
            staccato?.isStaccato,
            (accent?.accentuated || 0) > 0,
            ghost?.isGhost,
            tie?.isTieDestination,
          ];
        },
        [true, true, [0, 4], true, true, true, true, true, true, true],
      ],
      // A bend is counted in quarter tones, so 4 is a whole tone.
      ['3.3{b (0 4)}.1 |', (score) => notesOf(score)[0]?.bendPoints?.at(-1)?.value, 4],
    ],
  },
  {
    says: 'A beat effect stands after the duration: `3.3.4{d}` dotted, `{tu 3}` triplet, `{dy mf}` dynamics, `{txt "text"}`, `{ch "Am"}` chord name. Several share one pair of braces: `3.3.4{d dy f}`.',
    valid: ['3.3.4{d} 3.3.8 3.3.4{dy mf} 3.3.4{txt "text"} | 3.3.4{ch "Am"} 3.3.4{d dy f} 3.3.8 3.3.8{tu 3} 3.3.8{tu 3} 3.3.8{tu 3} |'],
    facts: [
      [
        '3.3.4{d} 3.3.8 3.3.4{dy mf} 3.3.4{txt "text"} | 3.3.4{ch "Am"} 3.3.4{d dy f} 3.3.8 3.3.8{tu 3} 3.3.8{tu 3} 3.3.8{tu 3} |',
        (score) => {
          const [dotted, , loud, worded, named, both, , triplet] = beatsOf(score);
          return [dotted?.dots, loud?.dynamics, worded?.text, named?.chord?.name, both?.dots, both?.dynamics, triplet?.tupletNumerator, triplet?.tupletDenominator];
        },
        // alphaTab numbers the dynamics from ppp = 0, so mf is 4 and f is 5.
        [1, 4, 'text', 'Am', 1, 5, 3, 2],
      ],
    ],
  },
  {
    says: 'The topic list names them all under note properties and beat properties.',
    facts: [['3.3.1 |', () => ['Note properties: ', 'Beat properties: '].map((heading) => overviewText(referenceIndex()).includes('\n' + heading)), [true, true]]],
  },
  // 3. Durations
  {
    says: 'A duration is a number: `1` whole, `2` half, `4` quarter, `8` eighth, `16`, `32`, `64`. A number in between is an error: a triplet is not `3`.',
    valid: ['3.3.1 | 3.3.2 3.3.2 | 3.3.4 3.3.4 3.3.8 3.3.8 3.3.16 3.3.16 3.3.32 3.3.32 3.3.64 3.3.64 r.32 |'],
    problems: [
      ['3.3.3 r.2 r.4 |', 'AT209'],
      ['3.3.6 r.2 r.4 |', 'AT209'],
      ['3.3.12 r.2 r.4 |', 'AT209'],
    ],
    facts: [['3.3.1 | 3.3.2 3.3.2 | 3.3.4 3.3.4 3.3.8 3.3.8 3.3.16 3.3.16 3.3.32 3.3.32 3.3.64 3.3.64 r.32 |', (score) => beatsOf(score).map((beat) => beat.duration), [1, 2, 2, 4, 4, 8, 8, 16, 16, 32, 32, 64, 64, 32]]],
  },
  {
    says: 'It follows its note after a dot: `3.3.4` is fret 3, string 3, a quarter. Also `C4.8`, `r.2`, and once for a whole chord: `(0.1 1.2).2`.',
    valid: ['3.3.4 r.4 (0.1 1.2).2 |', 'C4.8 C4.8 r.4 r.2 |'],
    facts: [
      ['3.3.4 r.4 (0.1 1.2).2 |', (score) => [beatsOf(score).map((beat) => beat.duration), notesOf(score)[0]?.fret, pitchesOf(score)[0]], [[4, 4, 2], 3, 58]],
      ['C4.8 C4.8 r.4 r.2 |', (score) => beatsOf(score).map((beat) => beat.duration), [8, 8, 4, 2]],
    ],
  },
  {
    says: 'A beat without a duration takes that of the beat before: `3.3.8 5.3 7.3 5.3` is four eighths. A score starts with quarters. The duration carries on over bar lines and into the next voice, staff and track: give the first beat of each its own duration.',
    valid: ['3.3.8 5.3 7.3 5.3 r.2 |', '3.3 5.3 7.3 5.3 |', '3.3.8 5.3 7.3 5.3 3.3 5.3 7.3 5.3 | 3.3 5.3 7.3 5.3 3.3 5.3 7.3 5.3 |'],
    problems: [
      // Four beats that would fill the bar as quarters: they are eighths, because the duration came along.
      [t`\track ("A") :8 3.3*8 | \track ("B") 3.3 5.3 7.3 5.3 |`, 'bar-too-short', 'add up to 2/4'],
      [t`\track ("A") \staff :8 3.3*8 | \staff 3.3 5.3 7.3 5.3 |`, 'bar-too-short', 'add up to 2/4'],
      [t`\voice :8 3.3*8 | \voice 5.4 5.4 5.4 5.4 |`, 'bar-too-short', 'add up to 2/4'],
    ],
    facts: [['3.3.8 5.3 7.3 5.3 r.2 |', (score) => beatsOf(score).map((beat) => beat.duration), [8, 8, 8, 8, 2]]],
  },
  {
    says: '`:8` sets the duration for the beats after it: `:8 3.3 5.3 7.3 5.3`.',
    valid: [':8 3.3 5.3 7.3 5.3 r.2 |'],
    facts: [[':8 3.3 5.3 7.3 5.3 r.2 |', (score) => beatsOf(score).map((beat) => beat.duration), [8, 8, 8, 8, 2]]],
  },
  {
    says: 'A drum number takes no dot and duration, because `36.4` is fret 36 on string 4. Write `:4 36 38`.',
    valid: [drums + ':4 36 38 36 38 |'],
    problems: [[drums + '36.4 38.4 36.4 38.4 |', 'AT218']],
    facts: [['36.4 r.4 r.2 |', (score) => [notesOf(score)[0]?.fret, notesOf(score)[0]?.isStringed, pitchesOf(score)[0]], [36, true, 86]]],
  },
  {
    says: 'Dotted: `3.3.4{d}` lasts 3/8. Double dotted: `{dd}`.',
    valid: ['3.3.4{d} 3.3.8 3.3.4{dd} 3.3.16 |'],
    problems: [
      ['3.3.4{d} |', 'bar-too-short', 'add up to 3/8'],
      ['3.3.4{dd} |', 'bar-too-short', 'add up to 7/16'],
    ],
  },
  {
    says: 'Triplet: `{tu 3}` on each of the three beats: `3.3.8{tu 3} 5.3.8{tu 3} 7.3.8{tu 3}` lasts one quarter. For a run: `:8{tu 3} 3.3 5.3 7.3`, which holds until the next `:`.',
    valid: ['3.3.8{tu 3} 5.3.8{tu 3} 7.3.8{tu 3} r.4 r.2 |', ':8{tu 3} 3.3 5.3 7.3 :4 r r r |'],
    problems: [
      ['3.3.8{tu 3} 5.3.8{tu 3} 7.3.8{tu 3} |', 'bar-too-short', 'add up to 1/4'],
      // The rests have durations of their own and are triplets all the same.
      [':8{tu 3} 3.3 5.3 7.3 r.4 r.2 |', 'bar-too-short', 'add up to 3/4'],
    ],
  },
  {
    says: '`3.3.8*4` is the same beat four times.',
    valid: ['3.3.8*4 r.2 |'],
    facts: [['3.3.8*4 r.2 |', (score) => [beatsOf(score).length, pitchesOf(score)], [5, [58, 58, 58, 58]]]],
  },
  {
    says: 'A tie lengthens the note before: fretted `-.3.4` (on string 3), pitched `C4{t}.4`.',
    valid: ['3.3.2 -.3.4 r.4 |', 'C4.2 C4{t}.4 r.4 |'],
    facts: [
      ['3.3.2 -.3.4 r.4 |', (score) => notesOf(score).map((note) => [note.isTieDestination, note.realValue]), [[false, 58], [true, 58]]],
      ['C4.2 C4{t}.4 r.4 |', (score) => notesOf(score).map((note) => note.isTieDestination), [false, true]],
    ],
  },
  // 4. Bars
  {
    says: 'Every bar holds exactly what its time signature says. More is an error, less is an error.',
    valid: [':4 3.3 3.3 3.3 3.3 |'],
    problems: [
      [':4 3.3 3.3 3.3 |', 'bar-too-short'],
      [':4 3.3 3.3 3.3 3.3 3.3 |', 'bar-too-long'],
    ],
  },
  {
    says: 'A bar of 4/4 holds 4 quarters, or 8 eighths, or any mix that adds up to 4/4. Count every bar before you close it with `|`: `3.3.4{d} 5.3.8 7.3.2 |` is 3/8 + 1/8 + 4/8.',
    valid: [':4 3.3*4 | :8 3.3*8 | 3.3.4{d} 5.3.8 7.3.2 |'],
    problems: [
      ['3.3.4{d} |', 'bar-too-short', 'add up to 3/8'],
      ['5.3.8 |', 'bar-too-short', 'add up to 1/8'],
      ['7.3.2 |', 'bar-too-short', 'add up to 2/4'],
    ],
  },
  {
    says: '`\\ts (3 4)` at the start of a bar sets 3/4 from that bar on. Without it a score is in 4/4.',
    valid: [t`3.3.1 | \ts (3 4) 3.3.2{d} | 3.3.2{d} |`],
    facts: [[t`3.3.1 | \ts (3 4) 3.3.2{d} | 3.3.2{d} |`, (score) => signaturesOf(score), ['4/4', '3/4', '3/4']]],
  },
  {
    says: 'Pickup: `\\ac` at the start of the first bar lets it be shorter: `\\ac 3.3.4 | 3.3.2 5.3.2 |`.',
    valid: [t`\ac 3.3.4 | 3.3.2 5.3.2 |`],
    problems: [['3.3.4 | 3.3.2 5.3.2 |', 'bar-too-short']],
  },
  {
    says: 'Repeat: `\\ro` at the start of its first bar, `\\rc (2)` at the start of its last bar (2 = played twice).',
    valid: [t`\ro 3.3.1 | 3.3.1 | \rc (2) 3.3.1 |`],
    facts: [
      [t`\ro 3.3.1 | 3.3.1 | \rc (2) 3.3.1 |`, (score) => score.masterBars.map((bar) => [bar.isRepeatStart, bar.repeatCount]), [[true, 0], [false, 0], [false, 2]]],
      // Written after the beats, the tag belongs to a bar of its own.
      [t`\ro 3.3.1 | 3.3.1 | 3.3.1 \rc (2) |`, (score) => score.masterBars.map((bar) => bar.repeatCount), [0, 0, 0, 2]],
    ],
  },
  {
    says: 'Two voices on one staff: `\\voice`, all bars of the first voice, `\\voice`, all bars of the second. Each voice fills each of its bars.',
    valid: [t`\voice 3.3.1 | 3.3.1 | \voice :2 5.4 5.4 | 5.4 5.4 |`],
    problems: [[t`\voice 3.3.1 | 3.3.1 | \voice :2 5.4 5.4 | 5.4 |`, 'bar-too-short', 'Voice 2']],
    facts: [[t`\voice 3.3.1 | 3.3.1 | \voice :2 5.4 5.4 | 5.4 5.4 |`, (score) => staffOf(score).bars.map((bar) => bar.voices.map((voice) => voice.beats.length)), [[1, 2], [1, 2]]]],
  },
  {
    says: 'All tracks have the same number of bars.',
    valid: [t`\track ("A") 3.3.1 | 3.3.1 | \track ("B") 3.3.1 | r.1 |`],
    problems: [[t`\track ("A") 3.3.1 | 3.3.1 | \track ("B") 3.3.1 |`, 'trailing-silence']],
  },
  // 5. Rests
  {
    says: '`r` is a rest and takes a duration like a note: `r.4`, `r.8`, `:8 3.3 r 5.3 r`. It is a lower-case r.',
    valid: [':8 3.3 r 5.3 r r.4 r.8 r.8 |'],
    problems: [['R.1 |', 'AT209']],
    facts: [[':8 3.3 r 5.3 r r.4 r.8 r.8 |', (score) => beatsOf(score).map((beat) => [beat.isRest, beat.duration]), [[false, 8], [true, 8], [false, 8], [true, 8], [true, 4], [true, 8], [true, 8]]]],
  },
  {
    says: '`r.1` alone in a bar is a full-bar rest: it fills the bar in every time signature, 3/4 and 6/8 too. A bare `r` is no bar of rest: it lasts as long as the beat before it.',
    valid: [t`\ts (3 4) r.1 | \ts (6 8) r.1 | \ts (5 4) r.1 | \ts (2 4) r.1 |`],
    problems: [
      [':4 3.3 5.3 7.3 5.3 | r |', 'bar-too-short', 'add up to 1/4'],
      // A whole note is no full-bar rest.
      [t`\ts (3 4) 3.3.1 |`, 'bar-too-long'],
    ],
  },
  // 6. Chords
  {
    says: 'Notes that sound together stand in parentheses, separated by spaces, with one duration after the closing parenthesis: `(0.1 1.2 0.3 2.4 3.5).2`, `(C4 E4 G4).1`, `(36 42).8`.',
    valid: ['(0.1 1.2 0.3 2.4 3.5).2 r.2 |', '(C4 E4 G4).1 |', drums + '(36 42).8 (36 42).8 r.4 r.2 |'],
    problems: [['(0.1, 1.2).1 |', 'AT202']],
    facts: [
      ['(0.1 1.2 0.3 2.4 3.5).2 r.2 |', (score) => beatsOf(score).map((beat) => [beat.notes.length, beat.duration]), [[5, 2], [0, 2]]],
      ['(C4 E4 G4).1 |', (score) => pitchesOf(score), [60, 64, 67]],
      [drums + '(36 42).8 (36 42).8 r.4 r.2 |', (score) => [drumsOf(score), beatsOf(score).map((beat) => beat.duration)], [[36, 42, 36, 42], [8, 8, 4, 2]]],
    ],
  },
  {
    says: 'A beat effect follows the duration: `(0.3 2.4).4{d}`. A note effect follows its note inside: `(5.3{h} 7.4).4`.',
    valid: ['(0.3 2.4).4{d} r.8 (5.3{h} 7.4).4 7.3.4 |'],
    facts: [['(0.3 2.4).4{d} r.8 (5.3{h} 7.4).4 7.3.4 |', (score) => [beatsOf(score)[0]?.dots, beatsOf(score)[2]?.notes.map((note) => note.isHammerPullOrigin)], [1, [true, false]]]],
  },
  // 8. Mistakes
  {
    says: 'A markdown fence: send the alphaTex alone, with no line of three backticks around it.',
    problems: [['```alphatex\n3.3.1 |\n```', 'AT209', 'markdown fence']],
    valid: ['3.3.1 |'],
  },
  {
    says: '`piano`, `guitar`, `bass` and `drums` are not names, and alphaTab plays an unknown name as a piano without saying so.',
    problems: ['piano', 'guitar', 'bass', 'drums'].map((name) => [t`\track ("A") { instrument `+ name + ' } C4.1 |', 'instrument-unknown'] as const),
    facts: ['piano', 'guitar', 'bass', 'drums'].map((name) => [t`\track ("A") { instrument `+ name + ' } C4.1 |', (score: Parameters<NonNullable<Claim['facts']>[number][1]>[0]) => score.tracks[0]?.playbackInfo.program, 0] as const),
  },
  {
    says: 'A bar tag after the first beat, which cuts the bar in two.',
    facts: [
      [t`3.3.2 \tempo (90) 5.3.2 |`, (score) => staffOf(score).bars.map((bar) => bar.voices[0]?.beats.length), [1, 1]],
      [t`\tempo (90) 3.3.2 5.3.2 |`, (score) => staffOf(score).bars.map((bar) => bar.voices[0]?.beats.length), [2]],
    ],
  },
  {
    says: 'A time signature change written only in a later track: the bars after it keep the old one.',
    facts: [
      [t`\track ("A") 3.3.1 | 3.3.2{d} | 3.3.2{d} | \track ("B") 3.3.1 | \ts (3 4) 3.3.2{d} | 3.3.2{d} |`, (score) => signaturesOf(score), ['4/4', '3/4', '4/4']],
      [t`\track ("A") 3.3.1 | \ts (3 4) 3.3.2{d} | 3.3.2{d} | \track ("B") 3.3.1 | 3.3.2{d} | 3.3.2{d} |`, (score) => signaturesOf(score), ['4/4', '3/4', '3/4']],
    ],
  },
  {
    says: 'An argument without parentheses, which swallows the note after it.',
    facts: [
      [t`\tuning (piano) C4.4 D4 E4 F4 |`, (score) => pitchesOf(score), [60, 62, 64, 65]],
      [t`\section ("Verse") C4.4 D4 E4 F4 |`, (score) => pitchesOf(score), [60, 62, 64, 65]],
    ],
    problems: [[t`\tuning piano C4.4 D4 E4 F4 |`, 'note-swallowed'], [t`\section "Verse" C4.4 D4 E4 F4 |`, 'note-swallowed']],
  },
];

/** Inline code of the basics that is no alphaTex: a pattern and the names of things. */
const words = ['fret.string', 'piano', 'guitar', 'bass', 'drums', '#', 'X', 'R', '|', ':'];

describe('the basics: every statement holds for alphaTab', () => {
  it.each(claims)('$says', (claim) => {
    prove(basics, claim);
  });

  it('alphaTab itself says nothing about an unknown instrument name', () => {
    expect(parse(t`\track ("A") { instrument guitar } C4.1 |`).diagnostics).toEqual([]);
  });

  it('no inline code stands in the basics that a proof has not run through alphaTab', () => {
    expect(unprovenSpans(basics, claims, words)).toEqual([]);
  });
});
