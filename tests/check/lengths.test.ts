import { describe, expect, it } from 'vitest';
import { parse } from '#dist/engine/parse.js';
import { checked, expectCheck, find, only, own, textAt, type Expected } from '../support/checked.js';

describe('the 50 appendix cases of the bar length research', () => {
  const cases: [string, string, Expected][] = [
    ['five quarters', '\\ts (4 4) 3.3.4*5 |', { errors: ['bar-too-long'] }],
    ['three quarters', '\\ts (4 4) 3.3.4*3 |', { errors: ['bar-too-short'] }],
    ['four quarters, no \\ts', '3.3.4*4 | 3.3.4*4', {}],
    ['triplets ok/short', ':8 {tu 3} 3.3*12 | :8 {tu 3} 3.3*11 |', { errors: ['bar-too-short'] }],
    ['septuplet ok (7:4)', '3.3.16{tu 7}*7 3.3.4*3 |', {}],
    ['9,11-tuplets ok', '3.3.32{tu 9}*9 3.3.4*3 | 3.3.32{tu 11}*11 3.3.4*3 |', {}],
    ['tu 5 3, tu 0 4, tu 3 0', '3.3.4{tu 5 3} | 3.3.4{tu 0 4} | 3.3.4{tu 3 0} |', { errors: ['bar-too-short', 'tuplet-invalid', 'tuplet-invalid'] }],
    ['dots', '3.3.4{d} 3.3.8 3.3.2 | 3.3.4{dd} 3.3.16 3.3.2 | 3.3.4{d} 3.3.4 3.3.2 |', { errors: ['bar-too-long'] }],
    ['very short dotted', '3.3.256{dd}*2 3.3.4*3 |', { errors: ['bar-too-short'] }],
    ['grace before beat, bar 1 start and bar 2 start', '3.3.8{gr} 3.3.4*4 | 3.3.8{gr} 3.3.4*4 | 3.3.4*4 |', {}],
    ['grace on beat / bend / mid', '3.3.8{gr ob} 3.3.4*4 | 3.3.4 3.3.8{gr b} 3.3.4*3 | 3.3.4*2 3.3.16{gr} 3.3.16{gr} 3.3.4*2 |', {}],
    ['grace trailing at bar end / only grace', '3.3.4*4 3.3.8{gr} | 3.3.8{gr} | 3.3.4*4 |', { errors: ['grace-only-voice'] }],
    ['two voices, v2 short', '\\voice 3.3.4*4 | 3.3.4*4 | \\voice 3.4.2 | 3.4.1 |', { errors: ['bar-too-short'] }],
    ['v2 missing bars', '\\voice 3.3.4*4 | 3.3.4*4 | \\voice 3.4.1 |', {}],
    ['v1 short, v2 full', '\\voice 3.3.4*2 | \\voice 3.4.1 |', { errors: ['bar-too-short'] }],
    ['voiceMode barWise', '\\voiceMode barWise \\voice 3.3.4*4 \\voice 3.4.2 | \\voice 3.3.4*4 \\voice 3.4.1 |', { errors: ['bar-too-short'] }],
    ['pickup \\ac under', '\\ts (4 4) \\ac 3.3.4 | 3.3.4*4 | 3.3.4*3 |', { errors: ['bar-too-short'] }],
    ['pickup \\ac over', '\\ac 3.3.4*5 | 3.3.4*4 |', { errors: ['pickup-too-long'] }],
    ['\\ac in middle', '3.3.4*4 | \\ac 3.3.4 | 3.3.4*4 |', { warnings: ['pickup-mid-score'] }],
    ['short first bar without \\ac', '3.3.4 | 3.3.4*4 |', { errors: ['bar-too-short'] }],
    ['\\ac with v2 different', '\\voice \\ac 3.3.4 | 3.3.4*4 | \\voice 3.4.8 | 3.4.1 |', { errors: ['pickup-voices-differ'] }],
    ['\\ac with r.1', '\\ac r.1 | 3.3.4*4 |', {}],
    ['free time, then untagged', '\\ft 3.3.4*7 | 3.3.4*3 |', { errors: ['bar-too-short'] }],
    ['empty mid + end', '3.3.4*4 | | 3.3.4*4 | |', {}],
    ['empty with ts change at end', '3.3.4*4 | \\ts (3 4) |', {}],
    ['empty text', '', { errors: ['no-notes'] }],
    ['only metadata', '\\title "x"', { errors: ['no-notes'] }],
    ['r.1 alone in 3/4 and 6/4', '\\ts (3 4) r.1 | \\ts (6 4) r.1 |', {}],
    ['r.1 + others / r.1{d} / 3.3.1 in 3/4', '\\ts (3 4) r.1 r.4 | r.1{d} | 3.3.1 |', { errors: ['bar-too-long', 'bar-too-long'] }],
    ['r.2 alone in 4/4', 'r.2 | 3.3.4*4 |', { errors: ['bar-too-short'] }],
    ['ts change + inherit', '\\ts (4 4) 3.3.4*4 | \\ts (3 4) 3.3.4*3 | 3.3.4*3 | 3.3.4*4 | \\ts (6 8) 3.3.8*6 |', { errors: ['bar-too-long'] }],
    ['ts change only in track 2', '\\track 3.3.4*4 | 3.3.4*3 | 3.3.4*3 | \\track 3.3.4*4 | \\ts (3 4) 3.3.4*3 | 3.3.4*3 |', { errors: ['ts-not-applied'] }],
    ['conflicting ts in two tracks', '\\track \\ts (4 4) 3.3.4*4 | \\track \\ts (3 4) 3.3.4*3 |', { errors: ['ts-conflict'] }],
    ['tracks of different length', '\\track 3.3.4*4 | 3.3.4*4 | \\track 3.3.4*4 |', { warnings: ['trailing-silence'] }],
    ['simile', '3.3.4*4 | \\simile simple | 3.3.4*4 |', {}],
    ['triplet feel', '\\tf triplet8th 3.3.8*8 |', {}],
    ['sticky duration surprise', '3.3.8 3.3 3.3 3.3 |', { errors: ['bar-too-short'] }],
    ['double whole', '\\ts (4 2) 3.3.-2 |', {}],
    ['missing barline', '3.3.4*8', { errors: ['bar-too-long'] }],
    ['real error', '3.9.4*4 |', { atErrors: ['AT208'], stage: 'semantic-error' }],
    ['9-tuplet bar complete, then one 256th missing without tuplets', '3.3.32{tu 9}*36 | 3.3.4*3 3.3.8 3.3.16 3.3.32 3.3.64 3.3.128 3.3.256 |', { errors: ['bar-too-short'] }],
    ['double dotted 256ths, complete', '3.3.256{dd}*4 3.3.256 3.3.32*7 3.3.4*3 |', {}],
    ['tie, chord, tremolo, dead slap', '3.3.2 -.3.4 (3.3 3.4).4 | 3.3.1{tp 3} | ().4{ds} *4 |', {}],
    ['stray dot after beat', '3.3.4*2 . 3.3.4*2 |', { errors: ['bar-too-short', 'bar-too-short'] }],
    ['metadata mid-bar', '3.3.4*2 \\ts (3 4) 3.3.4*3 |', { errors: ['bar-too-short'] }],
    ['tempo mid-bar', '3.3.4*2 \\tempo 90 3.3.4*2 |', { errors: ['bar-too-short', 'bar-too-short'] }],
    ['v1 empty bar vs v2 absent', '\\voice 3.3.4*4 | | 3.3.4*4 | \\voice 3.4.1 | 3.4.1 |', {}],
    ['two staves, second short', '\\staff 3.3.4*4 | \\staff 3.3.4*2 |', { errors: ['bar-too-short'] }],
    ['negative tuplet', '3.3.4{tu (-3 2)} |', { errors: ['tuplet-invalid'] }],
    ['grace with r.1', '\\ts (3 4) 3.3.8{gr} r.1 |', { errors: ['bar-too-long'] }],
  ];

  it.each(cases)('%s', (_name, alphatex, expected) => {
    expectCheck(alphatex, expected);
  });

  it('has 50 cases', () => {
    expect(cases).toHaveLength(50);
  });
});

describe('rule 1: a voice must add up exactly to the time signature', () => {
  it('names the exact lengths over the denominator of the signature, what to add, and points at the beats', () => {
    const alphatex = '3.3.4*4 |\n:8 {tu 3} 3.3*11 | :4 3.3*4 |';
    const problem = only(expectCheck(alphatex, { errors: ['bar-too-short'] }), 'bar-too-short');
    expect(problem).toEqual({
      id: 'bar-too-short',
      severity: 'error',
      message: 'The notes and rests add up to 11/12, but the bar is 4/4. Add 1/12.',
      where: { track: 1, staff: 1, bar: 2, voice: 1 },
      position: { start: { line: 2, col: 1, offset: 10 }, end: { line: 2, col: 17, offset: 26 } },
      excerpt: '  2 | :8 {tu 3} 3.3*11 | :4 3.3*4 |\n    | ^^^^^^^^^^^^^^^^',
      see: ['durations'],
    });
    expect(textAt(alphatex, problem)).toBe(':8 {tu 3} 3.3*11');
  });

  it('cuts a length that no reader could use: a fraction of more than 40 characters', () => {
    const primes = [999983, 999979, 999961, 999959, 999953, 999931, 999917, 999907];
    const alphatex = primes.map((prime) => '3.3.4{tu (' + prime + ' 1)}').join(' ') + ' |';
    const { message } = only(expectCheck(alphatex, { errors: ['bar-too-short'] }), 'bar-too-short');
    expect(message).toMatch(/^The notes and rests add up to \d{40}\.\.\.\(cut\), but the bar is 4\/4\. Add \d{40}\.\.\.\(cut\)\./);
    expect(message.length).toBeLessThan(250);
  });

  it('says what to remove from a bar that is too long', () => {
    const alphatex = '3.3.4*4 | \\ts (6 8) 3.3.4*4 | 3.3.8*6 |';
    const problem = only(expectCheck(alphatex, { errors: ['bar-too-long'] }), 'bar-too-long');
    expect(problem.message).toBe('The notes and rests add up to 8/8, but the bar is 6/8. Remove 2/8.');
    expect(problem.see).toEqual(['durations']);
    expect(problem.where).toEqual({ track: 1, staff: 1, bar: 2, voice: 1 });
    expect(textAt(alphatex, problem)).toBe('3.3.4*4');
  });

  it('says in which track, staff, bar and voice, counted from 1', () => {
    const report = checked('\\track "A" \\staff {score} C4.2 | \\staff {score} \\voice C3.1 | \\voice C3.2 | \\track "B" 3.3.4*3 |');
    expect(find(report, 'bar-too-short').map((problem) => problem.where)).toEqual([
      { track: 1, staff: 1, bar: 1, voice: 1 },
      { track: 1, staff: 2, bar: 1, voice: 2 },
      { track: 2, staff: 1, bar: 1, voice: 1 },
    ]);
  });

  it('names a single rest that fills the gap, when there is one', () => {
    const advice = (alphatex: string) => / (Add [^.]+(\.\d+(\{d\})?)?)\./.exec(only(checked(alphatex), 'bar-too-short').message)?.[1];
    expect(advice('3.3.4*3 | 3.3.4*4 | 3.3.4*4 |')).toBe('Add 1/4, for example the rest r.4');
    expect(advice('3.3.2 | 3.3.4*4 | 3.3.4*4 |')).toBe('Add 2/4, for example the rest r.2');
    expect(advice('3.3.4 | 3.3.4*4 | 3.3.4*4 |')).toBe('Add 3/4, for example the rest r.2{d}');
    expect(advice('3.3.8*5 | 3.3.4*4 | 3.3.4*4 |')).toBe('Add 3/8, for example the rest r.4{d}');
    expect(advice('\\ts (4 2) 3.3.2 | 3.3.1*2 |')).toBe('Add 3/2, for example the rest r.1{d}');
    expect(advice('\\ts (4 2) 3.3.1 | 3.3.1*2 |')).toBe('Add 2/2, for example the rest r.1');
    expect(advice('3.3.4*3 3.3.8 3.3.16 3.3.32 3.3.64 3.3.128 | 3.3.4*4 |')).toBe('Add 1/128, for example the rest r.128');
    expect(advice('3.3.4*3 3.3.8 3.3.16 3.3.32 3.3.64 3.3.128 3.3.256 | 3.3.4*4 |')).toBe('Add 1/256, for example the rest r.256');
    expect(advice('3.3.8*3 | 3.3.4*4 | 3.3.4*4 |')).toBe('Add 5/8, for example the rests r*5');
    expect(advice('\\ts (4 1) 3.3.1 | 3.3.1*4 |')).toBe('Add 3/1, for example the rests r*3');
    expect(advice('3.3.4*3 3.3.8{tu 3}*2 | 3.3.4*4 |')).toBe('Add 1/12');
    expect(advice('3.3.4*3 3.3.8{tu 3} | 3.3.4*4 |')).toBe('Add 1/6');
    expect(advice('3.3.4*3 3.3.16{tu (3 4)} | 3.3.4*4 |')).toBe('Add 1/6');
  });

  it('a tick tolerance would get these wrong; exact fractions do not', () => {
    expectCheck('3.3.32{tu 9}*36 |'); // 24 ticks short in alphaTab, exactly full
    expectCheck('3.3.4*3 3.3.8 3.3.16 3.3.32 3.3.64 3.3.128 3.3.256 |', { errors: ['bar-too-short'] }); // 15 ticks short, really short
  });

  it('6/8, 5/4, 7/8, 2/2 and 12/8 bars', () => {
    expectCheck('\\ts (6 8) 3.3.8*6 | \\ts (5 4) 3.3.4*5 | \\ts (7 8) 3.3.8*7 | \\ts (2 2) 3.3.2*2 | \\ts (12 8) 3.3.4{d}*4 |');
    expectCheck('\\ts (6 8) 3.3.4*3 | 3.3.4*4 |', { errors: ['bar-too-long'] });
  });

  it('a tuplet written on a duration change carries into the next bar', () => {
    // ":8 {tu 3}" stays active until the next ":n", so bar 2 needs triplets too
    expectCheck(':8 {tu 3} 3.3*12 | 3.3*12 |');
    expectCheck(':8 {tu 3} 3.3*12 | 3.3*8 |', { errors: ['bar-too-short'] });
    expectCheck(':8 {tu 3} 3.3*12 | :8 3.3*8 |');
  });

  it('percussion, pitched and fretted staves are all measured', () => {
    expectCheck('\\track "D" {instrument percussion}\n\\articulation defaults\n:8 KickHit*8 | :8 SnareHit*7 |', { errors: ['bar-too-short'] });
    expectCheck('\\tuning piano\n:4 C4 D4 E4 F4 | :4 C4 D4 E4 F4 G4 |', { errors: ['bar-too-long'] });
  });

  it('measures two and four whole notes, written as -2 and -4', () => {
    expectCheck('\\ts (8 2) 3.3.-4 | \\ts (4 2) 3.3.-2 | \\ts (4 4) 3.3.-2 |', { errors: ['bar-too-long'] });
  });
});

describe('rule 2: bars and voices with nothing in them', () => {
  it('a silent bar, a silent voice and a simile bar are fine', () => {
    expectCheck('3.3.4*4 | | 3.3.4*4 |');
    expectCheck('\\voice 3.3.4*4 | 3.3.4*4 | \\voice | 5.4.1 |');
    expectCheck('3.3.4*4 | \\simile simple | \\simile simple |');
  });
});

describe('rule 3: a partly filled second voice', () => {
  it('is an error even when voice 1 is complete, and the message says to fill or remove it', () => {
    const problem = only(expectCheck('\\voice 3.3.4*4 | 3.3.4*4 | 3.3.4*4 | \\voice 5.4.1 | 5.4.2 |', { errors: ['bar-too-short'] }), 'bar-too-short');
    expect(problem.where).toEqual({ track: 1, staff: 1, bar: 2, voice: 2 });
    expect(problem.message).toBe(
      'The notes and rests add up to 2/4, but the bar is 4/4. Add 2/4, for example the rest r.2. Voice 2 must fill its bar as well: fill it up with rests, or remove it from this bar.',
    );
    expect(problem.see).toEqual(['durations', '\\voice']);
  });

  it('gives a short first voice no such advice', () => {
    const problem = only(expectCheck('\\voice 3.3.4*4 | 3.3.4*2 | 3.3.4*4 | \\voice 5.4.1 | 5.4.1 |', { errors: ['bar-too-short'] }), 'bar-too-short');
    expect(problem.message).toBe('The notes and rests add up to 2/4, but the bar is 4/4. Add 2/4, for example the rest r.2.');
    expect(problem.see).toEqual(['durations']);
  });
});

describe('rule 4: a short bar without \\ac', () => {
  it('suggests \\ac only for the first and the last bar', () => {
    const report = checked('3.3.4 | 3.3.4*4 | 3.3.4*2 | 3.3.4*4 | 3.3.4*3 |');
    expect(report.errors.map((problem) => [problem.where?.bar, problem.message.includes('\\ac'), problem.see])).toEqual([
      [1, true, ['durations', '\\ac']],
      [3, false, ['durations']],
      [5, true, ['durations', '\\ac']],
    ]);
    expect(report.errors[0]?.message).toBe(
      'The notes and rests add up to 1/4, but the bar is 4/4. Add 3/4, for example the rest r.2{d}. If this bar is meant as a pickup, write \\ac at its start.',
    );
  });

  it('does not suggest \\ac for a bar that is too long', () => {
    expect(only(checked('3.3.4*5 |'), 'bar-too-long').message).not.toContain('\\ac');
  });

  it('gives both pieces of advice to a short second voice in the last bar when the first voice is as short', () => {
    const problem = checked('\\voice 3.3.2 | \\voice 5.4.2 |').errors[1];
    expect(problem?.message).toContain('Voice 2 must fill its bar as well');
    expect(problem?.message).toContain('write \\ac at its start');
    expect(problem?.see).toEqual(['durations', '\\voice', '\\ac']);
  });
});

describe('rule 5: pickup bars (\\ac)', () => {
  it('shorter or equal is fine, longer is an error', () => {
    expectCheck('\\ac 3.3.4 | 3.3.4*4 |');
    expectCheck('\\ac 3.3.4*4 | 3.3.4*4 |');
    const alphatex = '\\ac 3.3.4*5 | 3.3.4*4 |';
    const problem = only(expectCheck(alphatex, { errors: ['pickup-too-long'] }), 'pickup-too-long');
    expect(problem.message).toBe(
      'The notes and rests of this pickup bar (\\ac) add up to 5/4, more than the time signature 4/4. A pickup bar is at most as long as the time signature: remove 1/4.',
    );
    expect(problem.where).toEqual({ track: 1, staff: 1, bar: 1, voice: 1 });
    expect(problem.see).toEqual(['\\ac']);
    expect(textAt(alphatex, problem)).toBe('3.3.4*5');
  });

  it('rule 5a: the first and the last bar give no warning, any other bar does', () => {
    expectCheck('\\ac 3.3.4 | 3.3.4*4 | \\ac 3.3.4*3 |');
    const alphatex = '3.3.4*4 | \\ac 3.3.4 | 3.3.4*4 |';
    const problem = only(expectCheck(alphatex, { warnings: ['pickup-mid-score'] }), 'pickup-mid-score');
    expect(problem).toEqual({
      id: 'pickup-mid-score',
      severity: 'warning',
      message: 'Bar 2 is marked as a pickup bar (\\ac), but it is neither the first nor the last bar. Remove \\ac, and fill the bar if it is short, unless a short bar is meant here.',
      where: { bar: 2 },
      position: { start: { line: 1, col: 11, offset: 10 }, end: { line: 1, col: 14, offset: 13 } },
      excerpt: '  1 | 3.3.4*4 | \\ac 3.3.4 | 3.3.4*4 |\n    |           ^^^',
      see: ['\\ac'],
    });
    expect(textAt(alphatex, problem)).toBe('\\ac');
  });

  it('rule 5a: points at the \\ac of that bar, not at another tag of the bar and not at the \\ac of another bar', () => {
    expect(only(checked('3.3.4*4 | \\ts (4 4) \\ac 3.3.4 | 3.3.4*4 |'), 'pickup-mid-score').position?.start.offset).toBe(20);
    expect(only(checked('\\ac 3.3.4 | 3.3.4*4 | \\ac 3.3.4 | 3.3.4*4 |'), 'pickup-mid-score').position?.start.offset).toBe(22);
  });

  it('\\ac written in one track only applies to all tracks, whichever track writes it', () => {
    expectCheck('\\track "A" \\ac 3.3.4 | 3.3.4*4 | \\track "B" 3.3.4 | 3.3.4*4 |');
    expectCheck('\\track "A" 3.3.4 | 3.3.4*4 | \\track "B" \\ac 3.3.4 | 3.3.4*4 |');
    expectCheck('\\voice 3.3.4 | 3.3.4*4 | \\voice \\ac 3.4.4 | 3.4.1 |');
  });

  it('rule 5b: all voices that play must agree, across staves and tracks', () => {
    const alphatex = '\\track "A" \\ac 3.3.4 | 3.3.4*4 | \\track "B" 3.3.8 | 3.3.4*4 |';
    const problem = only(expectCheck(alphatex, { errors: ['pickup-voices-differ'] }), 'pickup-voices-differ');
    expect(problem.message).toBe(
      'Pickup bar 1: all voices that play in a pickup bar must be equally long, but they are 1/4 (track 1, staff 1, voice 1) and 1/8 (track 2, staff 1, voice 1). Make them the same length; a voice that only rests can hold a single whole rest (r.1).',
    );
    expect(problem.where).toEqual({ track: 2, staff: 1, bar: 1, voice: 1 });
    expect(problem.see).toEqual(['\\ac']);
    expect(textAt(alphatex, problem)).toBe('3.3.8');
    expectCheck('\\track "P" \\staff {score} \\ac C4.4 | C4.1 | \\staff {score} C3.2 | C3.1 |', { errors: ['pickup-voices-differ'] });
    expectCheck('\\track "A" \\ac 3.3.4 | 3.3.4*4 | \\track "B" | 3.3.4*4 |'); // a silent voice does not take part
  });

  it('rule 5b: names five voices at most and counts the rest, so that the message does not grow with the score', () => {
    const tracks = Array.from({ length: 30 }, (_, index) => '\\track "T' + index + '" ' + (index === 0 ? '\\ac ' : '') + (index === 29 ? '3.3.8' : '3.3.4') + ' | r.1 |');
    const problem = only(expectCheck(tracks.join('\n'), { errors: ['pickup-voices-differ'] }), 'pickup-voices-differ');
    expect(problem.where).toEqual({ track: 30, staff: 1, bar: 1, voice: 1 });
    expect(problem.message).toBe(
      'Pickup bar 1: all voices that play in a pickup bar must be equally long, but they are 1/4 (track 1, staff 1, voice 1), 1/4 (track 2, staff 1, voice 1), 1/4 (track 3, staff 1, voice 1), 1/4 (track 4, staff 1, voice 1), 1/4 (track 5, staff 1, voice 1) and 25 more. Make them the same length; a voice that only rests can hold a single whole rest (r.1).',
    );
  });

  it('rule 5b: reports the first voice that differs, and lists every voice once', () => {
    const report = expectCheck('\\track "A" \\ac 3.3.4 | r.1 | \\track "B" 3.3.4 | r.1 | \\track "C" 3.3.2 | r.1 | \\track "D" 3.3.8 | r.1 |', { errors: ['pickup-voices-differ'] });
    const problem = only(report, 'pickup-voices-differ');
    expect(problem.where).toEqual({ track: 3, staff: 1, bar: 1, voice: 1 });
    expect(problem.message).toContain('1/4 (track 1, staff 1, voice 1), 1/4 (track 2, staff 1, voice 1), 2/4 (track 3, staff 1, voice 1) and 1/8 (track 4, staff 1, voice 1)');
  });

  it('a lone whole rest in a pickup bar fits any pickup length (rule 7)', () => {
    expectCheck('\\track "A" \\ac 3.3.4 | 3.3.4*4 | \\track "B" r.1 | 3.3.4*4 |');
    expectCheck('\\ts (3 4) \\ac r.1 | 3.3.4*3 |');
  });

  it('a free-time pickup in mid-score still gets the position warning, but no length checks', () => {
    expectCheck('\\voice 3.3.4*4 | \\ft \\ac 3.3.4*9 | 3.3.4*4 | \\voice 5.4.1 | 5.4.4 | 5.4.1 |', { warnings: ['pickup-mid-score'] });
  });

  it('a pickup written mid-bar splits the bar; only the part without \\ac is short', () => {
    const report = expectCheck('3.3.4*2 \\ac 3.3.4*2 | 3.3.4*4 |', { errors: ['bar-too-short'], warnings: ['pickup-mid-score'] });
    expect(only(report, 'bar-too-short').message).toContain('cut the bar in two at \\ac (line 1, column 9)');
  });
});

describe('rule 6: free time (\\ft)', () => {
  it('gets no length check at all, also not between voices', () => {
    expectCheck('\\ft 3.3.4*7 | 3.3.4*4 |');
    expectCheck('\\voice \\ft 3.3.4*7 | 3.3.4*4 | \\voice 5.4.4 | 5.4.1 |');
    expectCheck('\\ft \\ac 3.3.4*9 |');
  });

  it('covers only its own bar', () => {
    expectCheck('\\ft 3.3.4*7 | 3.3.4*3 |', { errors: ['bar-too-short'] });
  });
});

describe('rule 7: a full-bar rest', () => {
  it.each([
    'r.1 |',
    '\\ts (3 4) r.1 |',
    '\\ts (6 8) r.1 |',
    '\\ts (5 4) r.1 |',
    '\\ts (2 4) r.1 |',
    '\\ts (3 4) r.1{d} |',
    '\\ts (3 4) r.1{dd} |',
    '\\ts (3 4) r.1{tu 3} |',
    '\\ts (3 4) \\voice 3.3.4*3 | 3.3.4*3 | \\voice r.1 |',
    '\\voiceMode barWise \\ts (3 4) \\voice 3.3.4*3 \\voice r.1 |',
    '\\ts (3 4) \\ac r.1 | 3.3.4*3 |',
    '\\ts (3 4) :1 r |',
    '\\track "D" {instrument percussion} \\ts (3 4) r.1 |',
  ])('fills the bar: %s', (alphatex) => {
    expectCheck(alphatex);
  });

  it('with a grace note before it, it counts as an ordinary whole rest: too long in 3/4, exact in 4/4', () => {
    expectCheck('\\ts (3 4) 3.3.8{gr} r.1 |', { errors: ['bar-too-long'] });
    expectCheck('3.3.8{gr} r.1 |');
  });

  it('is not: two rests, a half rest, a whole note, a doubled whole rest', () => {
    expectCheck('\\ts (3 4) r.1 r.4 |', { errors: ['bar-too-long'] });
    expectCheck('\\ts (3 4) r.2 |', { errors: ['bar-too-short'] });
    expectCheck('\\ts (3 4) 3.3.1 |', { errors: ['bar-too-long'] });
    expectCheck('\\ts (3 4) r.1*2 |', { errors: ['bar-too-long'] });
  });
});

describe('rule 8: grace notes', () => {
  it('have no length', () => {
    expectCheck('3.3.8{gr} 3.3.4*4 | 3.3.4*2 3.3.16{gr} 3.3.16{gr} 3.3.4*2 |');
  });

  it('a voice that holds only grace notes is an error, with the position of the grace notes', () => {
    const alphatex = '3.3.4*4 | 3.3.8{gr} 5.3.8{gr} | 3.3.4*4 |';
    const problem = only(expectCheck(alphatex, { errors: ['grace-only-voice'] }), 'grace-only-voice');
    expect(problem.message).toBe(
      'This voice holds only grace notes in this bar. A grace note needs a main note after it in the same voice and bar: add that note, or remove the grace note.',
    );
    expect(problem.where).toEqual({ track: 1, staff: 1, bar: 2, voice: 1 });
    expect(problem.see).toEqual(['gr']);
    expect(textAt(alphatex, problem)).toBe('3.3.8{gr} 5.3.8{gr}');
  });

  it('also in a free-time bar', () => {
    expectCheck('\\ft 3.3.8{gr} | 3.3.4*4 |', { errors: ['grace-only-voice'] });
  });
});

describe('rule 9: tuplets, as far as lengths go', () => {
  it('valid tuplets, including explicit ratios', () => {
    expectCheck('3.3.4{tu (3 2)}*6 |');
    expectCheck('3.3.8{tu (5 4)}*10 |');
    expectCheck('3.3.4{tu (1 1)}*4 |');
  });

  it('NOT COVERED by a rule: fractional tuplet values are measured exactly, not rejected', () => {
    // Pins that {tu (3.5 2)} is accepted: a quarter becomes 1/4 * 2/3.5 = 1/7.
    expectCheck('3.3.4{tu (3.5 2)}*7 |');
    expectCheck('3.3.4{tu (3.5 2)}*6 |', { errors: ['bar-too-short'] });
  });

  it('huge and non-finite tuplet values do not slip through unmeasured', () => {
    expectCheck('3.3.4{tu (99999999999999999999 1)} |', { errors: ['bar-too-short'] });
    const alphatex = '3.3.4{tu (' + '9'.repeat(400) + ' 2)} |';
    const problem = only(expectCheck(alphatex, { errors: ['tuplet-invalid'] }), 'tuplet-invalid');
    expect(problem.message).toBe(
      'A tuplet in this bar has values that are not finite numbers (Infinity 2), so the bar cannot be measured. Write values such as {tu (3 2)}.',
    );
    expect(problem.where).toEqual({ track: 1, staff: 1, bar: 1, voice: 1 });
    expect(problem.see).toEqual(['tu']);
    expect(textAt(alphatex, problem)).toBe(alphatex.slice(0, -2));
    expectCheck('3.3.4{tu (2 ' + '9'.repeat(400) + ')} |', { errors: ['tuplet-invalid'] });
  });

  it('one value that is not finite is enough, whatever the other one is', () => {
    const huge = '9'.repeat(400);
    expect(only(checked('3.3.4{tu (1 ' + huge + ')} 3.3.4*3 | 3.3.4*4 |'), 'tuplet-invalid').message).toContain('(1 Infinity)');
    expect(only(checked('3.3.4{tu (' + huge + ' 1)} 3.3.4*3 | 3.3.4*4 |'), 'tuplet-invalid').message).toContain('(Infinity 1)');
  });

  it('a voice with a zero or negative tuplet is reported once, by the value rule, and not measured', () => {
    expectCheck('3.3.4{tu (0 4)} 3.3.4*9 |', { errors: ['tuplet-invalid'] });
  });
});

describe('rule 10: bars that alphaTab splits', () => {
  it('a tag in mid-bar: both halves are short and both name the tag and its place', () => {
    const alphatex = '3.3.4*4 |\n3.3.4*2 \\tempo 90 3.3.4*2 |\n3.3.4*4 |';
    const report = expectCheck(alphatex, { errors: ['bar-too-short', 'bar-too-short'] });
    const cause = ' alphaTab cut the bar in two at \\tempo (line 2, column 9): a tag in the middle of a bar starts a new bar. Move \\tempo to the start of the bar.';
    expect(report.errors.map((problem) => problem.message)).toEqual([
      'The notes and rests add up to 2/4, but the bar is 4/4.' + cause,
      'The notes and rests add up to 2/4, but the bar is 4/4.' + cause,
    ]);
    expect(report.errors.map((problem) => problem.see)).toEqual([['basics'], ['basics']]);
    expect(report.errors.map((problem) => textAt(alphatex, problem))).toEqual(['3.3.4*2', '3.3.4*2']);
  });

  it('a stray dot: both halves name the dot, with its place', () => {
    const report = expectCheck('3.3.4*2 . 3.3.4*2 | 3.3.4*4 |', { errors: ['bar-too-short', 'bar-too-short'] });
    const cause = ' alphaTab cut the bar in two at the "." (line 1, column 9): a dot that stands alone starts a new bar. Remove the dot.';
    expect(report.errors.map((problem) => problem.message)).toEqual([
      'The notes and rests add up to 2/4, but the bar is 4/4.' + cause,
      'The notes and rests add up to 2/4, but the bar is 4/4.' + cause,
    ]);
    expect(report.errors.map((problem) => problem.see)).toEqual([['basics'], ['basics']]);
    expect(report.warnings.map((problem) => problem.id)).toEqual(['AT400']);
  });

  it('a trailing dot written as if it made a dotted note', () => {
    const report = expectCheck('3.3.4. 4.3.4 5.3.4 6.3.4 |', { errors: ['bar-too-short', 'bar-too-short'] });
    expect(report.errors[0]?.message).toContain('cut the bar in two at the "." (line 1, column 6)');
  });

  it('the split is named for a tag with arguments, and a split bar gets no other advice', () => {
    const problem = checked('3.3.4*2 \\section "Solo" 3.3.4*2 |').errors[0];
    expect(problem?.message).toBe(
      'The notes and rests add up to 2/4, but the bar is 4/4. alphaTab cut the bar in two at \\section (line 1, column 9): a tag in the middle of a bar starts a new bar. Move \\section to the start of the bar.',
    );
  });

  it('parts that do not fit into one bar are bars of their own: each is to be filled, and nothing is to be moved', () => {
    const messages = (alphatex: string) => checked(alphatex).errors.map((problem) => problem.message);
    const cut = (what: string, why: string) => 'The notes and rests add up to 2/4, but the bar is 4/4. alphaTab cut the bar in two at ' + what + ' (line 1, column 7): ' + why + ' starts a new bar.';
    expect(messages('3.3.2 \\section ("Solo") 3.3.1 |')).toEqual([cut('\\section', 'a tag in the middle of a bar') + ' Add 2/4, for example the rest r.2.']);
    expect(messages('3.3.2 . 3.3.1 |')).toEqual([cut('the "."', 'a dot that stands alone') + ' Add 2/4, for example the rest r.2.']);
  });

  it('parts that are too short together: the cut is to be undone, and what then lacks is named', () => {
    const repairs = (alphatex: string) => checked(alphatex).errors.map((problem) => problem.message.split(' starts a new bar.')[1]);
    expect(repairs('3.3.4 3.3.4 \\tempo (90) 3.3.4 |')).toEqual([' Move \\tempo to the start of the bar and add 1/4.', ' Move \\tempo to the start of the bar and add 1/4.']);
    expect(repairs('3.3.4 3.3.4 . 3.3.4 |')).toEqual([' Remove the dot and add 1/4.', ' Remove the dot and add 1/4.']);
  });

  it('all tags at the cut are to be moved, and a bar in three parts is measured as a whole', () => {
    const repairs = (alphatex: string) => checked(alphatex).errors.map((problem) => problem.message.split(' starts a new bar.')[1]);
    const both = ' Move \\tempo and \\section to the start of the bar.';
    expect(repairs('3.3.2 \\tempo (90) \\section ("B") 3.3.2 |')).toEqual([both, both]);
    const [first, second] = [' Move \\tempo to the start of the bar.', ' Move \\section to the start of the bar.'];
    expect(repairs('3.3.4 \\tempo (90) 3.3.4 \\section ("B") 3.3.2 | 3.3.1 |')).toEqual([first, second, second]);
  });

  it('a time signature at the cut counts for the whole bar once it stands at its start', () => {
    const repair = (alphatex: string) => checked(alphatex).errors[0]?.message.split(' starts a new bar.')[1];
    expect(repair('3.3.2 \\ts (3 4) 3.3.4 |')).toBe(' Move \\ts to the start of the bar.');
    expect(repair('3.3.2 \\ts (3 4) 3.3.2{d} |')).toBe(' Add 2/4, for example the rest r.2.');
  });

  it('a missing final bar line, a new track and a new voice are not splits', () => {
    for (const alphatex of ['3.3.4*4 | 3.3.4*3', '3.3.4*3 \\track "B" 3.3.4*4 |', '\\voice 3.3.4*4 | 3.3.4*3 \\voice 5.4.1 |', '\\staff 3.3.4*3 \\staff 3.3.4*4 |']) {
      const report = checked(alphatex);
      expect(own(report.errors), alphatex).toEqual(['bar-too-short']);
      expect(report.errors[0]?.message, alphatex).not.toContain('cut the bar');
    }
  });

  it('a bar that merely follows a complete bar is not the second half of a split', () => {
    const report = expectCheck('3.3.4*4 | \\tempo 90 3.3.4*2 | 3.3.4*4 |', { errors: ['bar-too-short'] });
    expect(report.errors[0]?.message).toBe('The notes and rests add up to 2/4, but the bar is 4/4. Add 2/4, for example the rest r.2.');
  });

  it('QUIRK: with barWise a tag in mid-bar after the first bar line does not split the bar', () => {
    // Pins alphaTab's behaviour: the same text splits the bar before the first bar line and not after it.
    expectCheck('\\voiceMode barWise 3.3.4*4 | 3.3.4*2 \\tempo 90 3.3.4*2 | 3.3.4*4 |');
    expectCheck('\\voiceMode barWise 3.3.4*2 \\tempo 90 3.3.4*2 | 3.3.4*4 |', { errors: ['bar-too-short', 'bar-too-short'] });
    const alphatex = '\\voiceMode barWise 3.3.4*4 | 3.3.4 3.3.4 \\tempo 100 3.3.4 | 3.3.4*4 |';
    const problem = only(expectCheck(alphatex, { errors: ['bar-too-short'] }), 'bar-too-short');
    expect(problem.message).toBe('The notes and rests add up to 3/4, but the bar is 4/4. Add 1/4, for example the rest r.4.');
    expect(textAt(alphatex, problem)).toBe('3.3.4 3.3.4 \\tempo 100 3.3.4');
  });

  it('QUIRK: a voice written in two pieces is measured as one, and a cut after its last piece is still named', () => {
    // Pins alphaTab's behaviour: after a bar tag, \voice keeps the bar that the tag opened, so the next piece of text goes into it too.
    const alphatex = '3.3.4*4 | \\ts (4 4) \\voice | 3.3.4*2 \\tempo 100 3.3.4*2 |';
    const report = expectCheck(alphatex, { errors: ['bar-too-short', 'bar-too-short'] });
    expect(report.errors.map((problem) => [problem.where, problem.position?.start.offset, problem.position?.end.offset])).toEqual([
      [{ track: 1, staff: 1, bar: 2, voice: 2 }, 29, 36],
      [{ track: 1, staff: 1, bar: 3, voice: 2 }, 48, 55],
    ]);
    for (const problem of report.errors) expect(problem.message).toContain('alphaTab cut the bar in two at \\tempo (line 1, column 38)');
  });

  it('QUIRK: a first \\voice tag that alphaTab ignores starts a new bar as well, and that is not called a cut', () => {
    // Pins a limit of rule 10: the cause is only named for a tag or a dot in mid-bar. Here the bar gets the ordinary advice.
    expect(only(checked('3.3.4*2 \\voice 3.3.4*4 |'), 'bar-too-short').message).not.toContain('cut the bar');
  });
});

describe('a beat whose notes are all hidden with {hide}', () => {
  it('counts as any other beat, although alphaTab calls it empty', () => {
    const [beat] = parse('3.3{hide}.4 |').score?.tracks[0]?.staves[0]?.bars[0]?.voices[0]?.beats || [];
    expect([beat?.isEmpty, beat?.notes.length]).toEqual([true, 1]);
    expectCheck('3.3{hide}.4 5.3 5.3 5.3 |');
    expectCheck('3.3{hide}.4 5.3 5.3 5.3 5.3 |', { errors: ['bar-too-long'] });
    expectCheck('3.3{hide}.4 5.3 | 3.3.1 |', { errors: ['bar-too-short'] });
    expectCheck('3.3{hide}.1 |');
    expectCheck('\\track ("A") 3.3.1 | 3.3.1 | \\track ("B") 3.3.1 | 3.3{hide}.1 |');
  });
});

describe('where a length problem points', () => {
  it('positions count code points, so text after an emoji is still cut correctly', () => {
    const alphatex = '\\title "🎸🎸"\n3.3.4*4 | 3.3.4*5 |';
    const problem = only(checked(alphatex), 'bar-too-long');
    expect(textAt(alphatex, problem)).toBe('3.3.4*5');
    expect([problem.position?.start.line, problem.position?.start.col]).toEqual([2, 11]);
  });

  it('in a score with several tracks, staves and voices', () => {
    const alphatex = '\\track "A"\n\\voice 3.3.4*4 | 3.3.4*4 |\n\\voice 5.4.1 | 5.4.2 |\n\\track "B"\n\\staff {score} C4.1 | C4.2 C4.4 |\n\\staff {score} C3.1 | C3.1 |';
    const report = checked(alphatex);
    expect(report.errors.map((problem) => [problem.where, textAt(alphatex, problem)])).toEqual([
      [{ track: 1, staff: 1, bar: 2, voice: 2 }, '5.4.2'],
      [{ track: 2, staff: 1, bar: 2, voice: 1 }, 'C4.2 C4.4'],
    ]);
  });

  it('from the first beat to the last, without the tags before and the bar line after', () => {
    const alphatex = '\\ts (3 4) \\tempo 90 3.3.4 3.3.4 | 3.3.4*3 |';
    expect(textAt(alphatex, only(checked(alphatex), 'bar-too-short'))).toBe('3.3.4 3.3.4');
  });
});
