import { describe, expect, it } from 'vitest';
import { barCells, tagsWithoutArguments } from '#dist/bar-cells.js';
import { documented } from '#dist/engine/reference/load.js';
import { parse } from '#dist/engine/parse.js';
import { precheck } from '#dist/precheck.js';
import { cellsMade, cellsRead } from './support/cells.js';
import { corpus } from './support/corpus.js';
import { generate, generateChaos } from './support/gen.js';
import { band, denseBand, guitar } from './support/scores.js';

const bars = (count: number, bar = 'r.1') => (bar + ' | ').repeat(count);
const t = String.raw;

describe('the cells of a text: bars times staves and voices', () => {
  it.each([
    ['one staff', bars(150), 150],
    ['a last bar without a bar line', 'r.1 | r.1', 2],
    ['no bar at all', '', 1],
    ['a header before the first track', t`\title ("A") \tempo (90) \track ("A") ` + bars(3), 3],
    ['a header with bare arguments', t`\title "A" \tempo 90 \track "A" ` + bars(3), 3],
    ['a header of bar tags', t`\ts (3 4) \ks (G) \track ("A") \staff {score} \voice ` + bars(3, 'r.2 {d}'), 3],
    ['two tracks', t`\track ("A") ${bars(3)} \track ("B") ${bars(3)}`, 6],
    ['tracks of different length: alphaTab fills the shorter one', t`\track ("A") ${bars(5)} \track ("B") ${bars(2)}`, 10],
    ['the first \\staff of a track names the staff it has', t`\track ("A") \staff {score} ${bars(3)} \track ("B") \staff {tabs} ${bars(3)}`, 6],
    ['the second one is one more', t`\track ("Piano") \staff {score} ${bars(4)} \staff {score} ${bars(4)}`, 8],
    ['voices one after the other', t`\voice ${bars(4)} \voice ${bars(4)}`, 8],
    ['voices one after the other, the second one shorter', t`\voice ${bars(4)} \voice ${bars(1)}`, 8],
    ['voices bar by bar', t`\voiceMode (barWise) ` + bars(4, t`\voice r.1 \voice r.1`), 8],
    ['voices bar by bar in two tracks', t`\voiceMode barWise \track "A" ${bars(4, t`\voice r.1 \voice r.1`)} \track "B" ${bars(4)}`, 12],
    ['a tag after a beat starts a bar', t`r.1 \ac r.1 \ro r.1`, 3],
    ['a stray dot after a beat starts a bar too', 'r.4 . 3.3.4 . (3.3 4.4).4 . r.4*2 . r', 5],
    ['the dots of a beat do not, and neither does one before the first beat', '. r.4 3.3.4 3 . 3 . 4 x.3.4 -.3.4 (3.3{v} 4.4).4{d} 3.3{v}.4 r.4', 1],
    ['tags at the start of a bar do not', bars(4, t`\ts (3 4) \tempo (90) \section ("A") \ac (3.3 4.4).2 {d}`), 4],
    ['a dot with a number after a multiplier starts a bar as well', t`\track ("D") { instrument percussion } r.4*2 . 36`, 2],
    ['a dot after the braces of a rest or a chord does', t`\track ("D") { instrument percussion } ` + 'r{d} . 36 (36 42){f} . 36 ', 3],
    ['a dot after a bar line does not', t`\track ("D") { instrument percussion } r | . 36 r`, 2],
    ['a voice whose last bar has no bar line', t`\voice r.1 | r.1 \voice r.1 | r.1`, 4],
    ['in barWise a tag starts a bar before the first bar line', t`\voiceMode (barWise) r.2 \tempo (90) r.2 | r.1 |`, 3],
    ['in barWise a tag starts none after it', t`\voiceMode (barWise) r.1 | r.2 \tempo (90) r.2 |`, 2],
    ['a tag in the last bar', t`r.1 | \ac`, 2],
    ['bar lines in strings and comments', t`\title ("|||") r.1 /* ||| */ | // |||`, 1],
  ])('%s', (_name, alphatex, cells) => {
    expect(barCells(alphatex)).toBe(cells);
    expect(cellsMade(alphatex)).toBe(cells);
  });

  it('knows the tags that take no argument: a beat after one of them is a beat (UPGRADE GUARD)', () => {
    const without = documented().filter(({ kind, definition }) => kind.endsWith('-tag') && definition.signatures.every(({ parameters }) => parameters.length === 0));
    expect(tagsWithoutArguments.toSorted()).toEqual(without.map(({ name }) => name.slice(1).toLowerCase()).sort());
  });
});

describe('correct scores under the limit', () => {
  it('8 tracks of 150 bars with one \\staff each have 1,200 cells and pass', () => {
    const track = (_: unknown, index: number) => t`\track ("T${index}") { instrument violin } \staff {score} ` + bars(150);
    const alphatex = Array.from({ length: 8 }, track).join('');
    expect(barCells(alphatex)).toBe(1_200);
    expect(precheck(alphatex)).toEqual({ ok: true });
  });

  it('is exact for the scores of the other tests', () => {
    for (const alphatex of [denseBand(300), guitar(40), band(['A', 'B', 'C'], 30)]) expect(barCells(alphatex)).toBe(cellsMade(alphatex));
  });

  it('is never more than twice the cells, on the hand-written scores', () => {
    for (const alphatex of Object.values(corpus)) expect(barCells(alphatex), alphatex).toBeLessThanOrEqual(2 * Math.max(1, cellsMade(alphatex) ?? Infinity));
  });
});

/** Fails with the texts whose count is below the cells that alphaTab makes. */
function expectNoUndercount(texts: readonly string[]): void {
  const under = texts.map((alphatex) => ({ alphatex: alphatex.slice(0, 120), counted: barCells(alphatex), made: Math.max(cellsMade(alphatex) || 0, cellsRead(alphatex)) }));
  expect(under.filter(({ counted, made }) => counted < made)).toEqual([]);
}

describe('no text gets past the count', () => {
  it('not the one that has few bar lines and many bars: a tag after every beat, in 45 staves', () => {
    const alphatex = t`\staff r.1 `.repeat(45) + t`r \ac `.repeat(300);
    expect(barCells(alphatex)).toBeGreaterThanOrEqual(cellsMade(alphatex) as number);
    expect(cellsMade(alphatex)).toBeGreaterThan(45 * 300);
    expect(precheck(t`\staff r.1 `.repeat(45) + t`r \ac `.repeat(16_000))).toMatchObject({ failure: { code: 'too-many-bar-cells' } });
  });

  it('not one that writes dots where no duration can stand: after a bar line, a rest, a chord or two pairs of braces', () => {
    const beats = ['r{d} . 36', 'r{d}.36', '(36 42){f} . 36', '| . 36', 'r | . 36', '(3.3 4.4){f}.4', '3.3{v}{f}.4', 'C4{v}{f} . C4', 'r.4{d} . 36'];
    const heads = ['', t`\track ("D") { instrument percussion } `, t`\track ("F") { instrument flute } `];
    expectNoUndercount(beats.flatMap((beat) => heads.map((head) => head + t`\staff r.1 `.repeat(3) + (beat + ' ').repeat(20))));
  });

  it('not one with a name that starts with a digit after a dot', () => {
    expectNoUndercount(['.4x.3.4', t`\track ("F") { instrument flute } .4-.4.4`, t`\track ("F") { instrument flute } .4x.3.3`]);
  });

  it('not one with a quoted voice mode', () => {
    expectNoUndercount([t`\voiceMode ("barWise") ` + bars(30, t`\voice r.1 \voice r.1`) + t`\staff r.1 `.repeat(20)]);
  });

  it('not one that changes the voice mode in the middle', () => {
    expectNoUndercount([
      t`r.1 | r.1 | \voice r.1 \voiceMode (barWise) | \voice r.1 | \voice r.1 \voice r.1 |`,
      t`\voiceMode (barWise) r.1 \voice r.1 \voice r.1 | \voiceMode (staffWise) \voice r.1 | r.1 | \voice r.1 |`,
    ]);
  });

  it('not one that writes a beat of any kind after any tag, over and over (UPGRADE GUARD: every tag of alphaTab)', () => {
    const beats = ['r', 'r.1', '3.3', '3.3.4', 'C4', 'C4.4', '36', '36.4', '-.3.4', 'x.3', '(3.3 4.4)', '(C4 E4).4', 'KickHit', '"Kick (hit)"', '"Kick (hit)".4', ':4 r', '{v} r', '2r.1', '2(3.3 4.4)', '"x"3.3', '(2)r', '("x") 3.3', '("x" 2)3.3'];
    const tags = documented().filter(({ kind }) => kind.endsWith('-tag'));
    const heads = ['', t`\track "D" { instrument percussion } \articulation (defaults) `, t`\voiceMode (barWise) `];
    let read = 0;
    for (const { name } of tags) {
      const texts = beats.flatMap((beat) => heads.map((head) => head + t`\staff r.1 ` + (name + ' ' + beat + ' ').repeat(6)));
      read += texts.filter((alphatex) => parse(alphatex).score).length;
      expectNoUndercount(texts);
    }
    expect(read).toBeGreaterThan(500);
  });

  it('no random score, in either voice mode (the long run is npm run test:oracle)', () => {
    expectNoUndercount(Array.from({ length: 400 }, (_, seed) => [generate(seed), generateChaos(seed)]).flat());
  });
});
