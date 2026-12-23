import { describe, expect, it } from 'vitest';
import { MAX_BAR_CELLS, MAX_BEATS, MAX_TEXT_LENGTH, TIME_LIMITS_MS } from '#dist/limits.js';
import { precheck, repeatedBeats } from '#dist/precheck.js';
import { guideTopics } from '#dist/shapes.js';
import { checked } from './support/checked.js';
import { examplesOf, guideText } from './support/content.js';
import { corpus } from './support/corpus.js';
import { copiedNotes } from './support/copied.js';
import { denseBand } from './support/scores.js';

const ok = { ok: true };
const tooManyBeats = (measured: number) => ({ ok: false, failure: { code: 'too-many-beats', limit: MAX_BEATS, measured } });
const tooManyCells = (measured: number) => ({ ok: false, failure: { code: 'too-many-bar-cells', limit: MAX_BAR_CELLS, measured } });

describe('the limits as numbers', () => {
  it('are 100,000 characters, 50,000 beats and 20,000 bar-and-track cells', () => {
    expect([MAX_TEXT_LENGTH, MAX_BEATS, MAX_BAR_CELLS]).toEqual([100_000, 50_000, 20_000]);
  });

  it('give a request that draws twenty seconds and every other one five', () => {
    expect(TIME_LIMITS_MS).toEqual({ validate: 5_000, reference: 5_000, render: 20_000 });
  });
});

describe('text length', () => {
  it('accepts an ordinary score and the empty text', () => {
    expect(precheck(':4 3.3 4.3 5.3 6.3 |')).toEqual(ok);
    expect(precheck('')).toEqual(ok);
  });

  it('accepts exactly 100,000 characters and refuses one more, naming the measured length', () => {
    expect(precheck(' '.repeat(100_000))).toEqual(ok);
    expect(precheck(' '.repeat(100_001))).toEqual({
      ok: false,
      failure: { code: 'input-too-long', limit: 100_000, measured: 100_001 },
    });
  });

  it('counts the JavaScript string length, so one emoji counts as two', () => {
    expect(precheck('🎸'.repeat(50_000))).toEqual(ok);
    expect(precheck('🎸'.repeat(50_000) + ' ')).toMatchObject({ failure: { code: 'input-too-long', measured: 100_001 } });
  });
});

describe('beats after expanding *n', () => {
  it('accepts 50,000 and refuses 50,001, naming the sum', () => {
    expect(precheck('3.3.4*50000 |')).toEqual(ok);
    expect(precheck('3.3.4*50001 |')).toEqual(tooManyBeats(50_001));
  });

  it('adds up the multipliers of the whole text', () => {
    expect(precheck('3.3.4*25000 | 3.3.4*25000 |')).toEqual(ok);
    expect(precheck('3.3.4*25000 | 3.3.4*25000 | r*1')).toEqual(tooManyBeats(50_001));
  });

  it.each([
    ['a space', '3.3.4 * 60000'],
    ['a line break', '3.3.4*\n60000'],
    ['a carriage return and a line break', '3.3.4*\r\n60000'],
    ['a tab and a vertical tab', '3.3.4*\t\v60000'],
    ['a block comment', '3.3.4* /* three */ 60000'],
    ['a line comment', '3.3.4* // three\n60000'],
    ['several comments', '3.3.4*/**//* a */ // b\n /* c */60000'],
  ])('finds the number after %s between the star and the number', (_name, text) => {
    expect(precheck(text)).toEqual(tooManyBeats(60_000));
  });

  it('refuses a multiplier that is no finite number', () => {
    expect(precheck('3.3.4*' + '9'.repeat(400) + ' |')).toEqual(tooManyBeats(Number.POSITIVE_INFINITY));
  });

  it('reads only the digits after the star, as alphaTab does: *50000.5 is *50000 and a stray .5', () => {
    expect(precheck('3.3.4*50000.5 |')).toEqual(ok);
    expect(precheck('3.3.4*50001.5 |')).toEqual(tooManyBeats(50_001));
  });

  it('gives a zero or negative multiplier no weight', () => {
    expect(precheck('3.3.4*-5 3.3.4*0 3.3.4*50000 |')).toEqual(ok);
    expect(precheck('3.3.4*-60000 |')).toEqual(ok);
  });

  it('does not take a star inside a string or a comment for a multiplier', () => {
    expect(precheck('\\title "5 *60000 stars" 3.3.4*4 |')).toEqual(ok);
    expect(precheck("\\title '*60000' 3.3.4*4 |")).toEqual(ok);
    expect(precheck('// *60000\n3.3.4*4 |')).toEqual(ok);
    expect(precheck('/* *60000 */ 3.3.4*4 |')).toEqual(ok);
    expect(precheck('/* bar 5 */ 60000.3.4 |')).toEqual(ok);
  });

  it('a line comment that ends the text without a line break hides its star as well', () => {
    expect(precheck('3.3.4*4 | // *99999')).toEqual({ ok: true });
    expect(precheck('3.3.4*4 | // *99999\n*50001')).toEqual({ ok: false, failure: { code: 'too-many-beats', limit: 50_000, measured: 50_005 } });
  });

  it('is not fooled by a comment opener inside a string, or a quote inside a comment', () => {
    expect(precheck('\\title "/*" 3.3.4*60000 | \\subtitle "*/"')).toEqual(tooManyBeats(60_000));
    expect(precheck('\\title "//" 3.3.4*60000 |')).toEqual(tooManyBeats(60_000));
    expect(precheck('// it\'s "\n3.3.4*60000 |')).toEqual(tooManyBeats(60_000));
    expect(precheck('/* " */ 3.3.4*60000 | /* " */')).toEqual(tooManyBeats(60_000));
  });

  it('ends a block comment at slash, star, slash, as alphaTab does', () => {
    expect(precheck('/*/ 3.3.4*60000 | /* */')).toEqual(tooManyBeats(60_000));
  });

  it('reads string escapes the way alphaTab does, so that an escaped quote does not end the string', () => {
    expect(precheck('\\title "a\\" *60000" 3.3.4*4 |')).toEqual(ok);
    expect(precheck('\\title "a\\\\" 3.3.4*60000 |')).toEqual(tooManyBeats(60_000));
    expect(precheck('\\title "\\u12"3" 3.3.4*60000 |')).toEqual(tooManyBeats(60_000));
  });

  it('takes only a number directly after the star, not a later one', () => {
    expect(precheck('3.3.4* x 60000 |')).toEqual(ok);
    expect(precheck('3.3.4*{v} 60000.3 |')).toEqual(ok);
  });

  it('stays quick on 100,000 characters of comment openers and stars', () => {
    const started = performance.now();
    expect(precheck('* /* '.repeat(20_000))).toEqual(ok);
    expect(precheck('* // '.repeat(20_000))).toEqual(ok);
    expect(precheck('*"'.repeat(50_000))).toEqual(ok);
    expect(performance.now() - started).toBeLessThan(500);
  });
});

describe('how much a repeated beat counts', () => {
  it.each([
    ['a note or a rest counts once', 'C4*10 r*5 |', 15],
    ['a chord counts once for each of its notes', '(C4 E4 G4).4*10 |', 30],
    ['only the beat that is repeated counts, not the ones before it', ':8 (C4 E4 G4) C4*10 3.3 5.3 (3.3 5.4)*10 |', 30],
    ['an effect and its arguments count as well, because alphaTab copies them too', '3.3{b (0 4 0)}.4*10 C4.4{d}*10 |', 70],
    ['whitespace, a comment and effects may stand before the star', '(C4 E4) . 4 /* here */ {tu (3 2)} * 10 |', 50],
    ['notes that stand together without a space are still several', '(3.3{h}4.4"x".3)*10 |', 40],
    ['of a tag nothing counts', '\\track ("A B" "C") {instrument flute} \\ts (3 4) \\tuning (E4 B3 G3 D3 A2 E2) 3.3*10 |', 10],
    ['a stray dot before the note does not make it weightless', '\\title "x" . 3.3*10 |', 10],
  ])('%s', (_name, alphatex, expected) => {
    expect(repeatedBeats(alphatex)).toBe(expected);
    expect(copiedNotes(alphatex)).toBeLessThanOrEqual(expected);
  });

  it('a second multiplier after the effects still repeats the whole chord, as alphaTab reads it', () => {
    expect(copiedNotes('(C4 E4)*0{v}*10 |')).toBe(20);
    expect(repeatedBeats('(C4 E4)*0{v}*10 |')).toBe(30);
    expect(repeatedBeats('(C4 E4)*1*10 |')).toBe(22);
  });

  it('a bracket that the text never closes ends at the bar line, so that the report can name it', () => {
    expect(repeatedBeats('(3.3 4.4 5.3 | 3.3*10 | {{ 3.3*10 | 3.3*10 |')).toBe(10 + 10 * 1 + 10);
  });

  it('refuses the chord of 200 notes that exhausted the engine 20,000 times over', () => {
    const chord = '(' + Array.from({ length: 200 }, (_, index) => 'CDEFGAB'.charAt(index % 7) + '2').join(' ') + ')';
    expect(precheck(chord + '.4*20000 |')).toEqual(tooManyBeats(4_000_000));
    expect(precheck(chord + '*0{v}*20000 |')).toEqual(tooManyBeats(4_020_000));
  });
});

describe('real scores stay under the limit', () => {
  it('no example of the guides comes to a hundredth of it', () => {
    const counts = guideTopics.flatMap((topic) => examplesOf(guideText(topic))).map(repeatedBeats);
    expect(counts.length).toBeGreaterThan(20);
    expect(Math.max(...counts)).toBeLessThan(MAX_BEATS / 100);
  });

  it('300 dense bars of a band, valid and near the text limit, come to less than half of it', () => {
    const score = denseBand(300);
    expect(checked(score)).toMatchObject({ valid: true, errorCount: 0, summary: { bars: 300, tracks: ['Rhythm', 'Lead', 'Bass', 'Drums'] } });
    expect(score.length).toBeGreaterThan(MAX_TEXT_LENGTH / 2);
    expect(precheck(score)).toEqual(ok);
    expect(repeatedBeats(score)).toBeLessThan(MAX_BEATS / 2);
  });
});

describe('bar-and-track cells (how they are counted is in bar-cells.test.ts)', () => {
  it('accepts 20,000 and refuses 20,001, naming the count', () => {
    expect(precheck('|'.repeat(20_000))).toEqual(ok);
    expect(precheck('|'.repeat(20_001))).toEqual(tooManyCells(20_001));
  });

  it.each([
    ['track', '\\track "A" ', ' \\TRACK "B" '],
    ['staff', '\\staff ', ' \\Staff '],
    ['voice', '\\voice ', ' \\VOICE '],
  ])('multiplies the bars by the number of %s tags, in any letter case', (_name, first, second) => {
    const two = (barLines: number) => first + '|'.repeat(barLines) + second + '|'.repeat(barLines);
    expect(precheck(two(10_000))).toEqual(ok);
    expect(precheck(two(10_001))).toEqual(tooManyCells(20_002));
  });

  it('refuses the score that needed 917 MB under the first count: 9,000 bars in 45 staves', () => {
    expect(precheck('\\staff r.1 '.repeat(45) + '| r.1 '.repeat(9_000))).toEqual(tooManyCells(9_001 * 45));
  });

  it('stays quick on 100,000 characters of tags, dots and brackets', () => {
    const started = performance.now();
    for (const part of ['\\voice ', 'r.4.', '(', '\\ac r ', '\\ ', '. ', '\\voicemode( ']) precheck(part.repeat(100_000 / part.length));
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});

describe('the order of the limits', () => {
  it('reports the text length before the beats, and the beats before the cells', () => {
    const tooLongAndTooManyBeats = '3.3.4*60000 ' + '|'.repeat(100_000);
    expect(precheck(tooLongAndTooManyBeats)).toMatchObject({ failure: { code: 'input-too-long' } });
    expect(precheck('3.3.4*60000 ' + '|'.repeat(30_000))).toMatchObject({ failure: { code: 'too-many-beats' } });
  });
});

describe('the beat count against what alphaTab reads (the long run on random texts is npm run test:oracle)', () => {
  it('is never below the notes that the syntax tree repeats, on the hand-written scores and on texts with comments and strings', () => {
    const tricky = ['3.3.4*4 /* *9 */ 3.3.4*2 |', '\\title "a*5" 3.3.4*3 |', '3.3.4 * 4 |', '3.3.4*4{v} |', "\\title 'it*7' 3.3*2 |", '3.3.4*0 3.3.4*-3 3.3*2 |', '(3.3 /* ) */ 4.4).8{tu (3 2)}*4 |'];
    for (const alphatex of [...Object.values(corpus), ...tricky]) {
      expect(repeatedBeats(alphatex), alphatex).toBeGreaterThanOrEqual(copiedNotes(alphatex));
    }
    expect(tricky.map(copiedNotes)).toEqual([6, 3, 4, 4, 2, 2, 8]);
  });
});
