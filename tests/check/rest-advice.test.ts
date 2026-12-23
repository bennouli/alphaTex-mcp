import { describe, expect, it } from 'vitest';
import { check } from '#dist/engine/check/check.js';
import type { ErrorProblem } from '#dist/shapes.js';
import { addedAfter, offeredRest } from '../support/advice.js';
import { find, only } from '../support/checked.js';
import { generate, rng } from '../support/gen.js';

const offered = (alphatex: string) => offeredRest(only(check(alphatex), 'bar-too-short').message);

/** Scores of short and full bars that set a duration or a tuplet for a range of notes in one bar and carry it into the next. */
function shortBars(seed: number): string {
  const random = rng(seed);
  const beat = () => {
    const change = random.chance(0.25) ? ':' + random.pick([2, 4, 8, 16, 32]) + random.pick(['', '', '{tu 3}', '{tu (5 4)}']) + ' ' : '';
    const duration = random.pick(['', '', '', '.2', '.4', '.8', '.16', '.32']);
    return change + random.pick(['3.3', 'r', '(3.3 5.4)', '-.3']) + duration + random.pick(['', '', '', '', '{d}', '{tu 3}', '{tu 5}', '{gr}']) + random.pick(['', '', '', '*2', '*3']);
  };
  const bar = () => Array.from({ length: 1 + random.int(5) }, beat).join(' ') + ' |';
  const voice = () => Array.from({ length: 1 + random.int(4) }, bar).join(' ');
  return '\\ts ' + random.pick(['(4 4)', '(3 4)', '(6 8)', '(7 8)', '(5 4)']) + ' ' + (random.chance(0.2) ? '\\voice ' + voice() + ' \\voice ' + voice() : voice());
}

describe('the rest that a message about a short bar offers', () => {
  it('is only offered when it is exactly as long as what is missing', () => {
    // A fifth has no rest of its own. Halving its denominator once offered r.2{d}, which is 3/4 long.
    expect(only(check('3.3.4{tu 5} 5.3.4{tu 5} |'), 'bar-too-short').message).toContain('Add 3/5.');
    expect(offered('\\ts (3 4) 3.3.4*2 3.3.16{tu 3} | r.1 | r.1 |')).toBeUndefined();
  });

  it('is not offered while a tuplet set for a range of notes would shorten it', () => {
    expect(only(check(':8{tu 3} 3.3*9 | r.1 | r.1 |'), 'bar-too-short').message).toBe(
      'The notes and rests add up to 3/4, but the bar is 4/4. Add 1/4. If this bar is meant as a pickup, write \\ac at its start.',
    );
    // The tuplet of one bar runs on into the next, until a duration change ends it.
    expect(offered(':8{tu 3} 3.3*12 | 3.3.4*3 | r.1 |')).toBeUndefined();
    expect(offered(':8{tu 3} 3.3*12 | :4 3.3*3 | r.1 |')).toBe('r.4');
  });

  it('keeps the running duration when notes after the bar take it over', () => {
    // r.4 would turn the eighths of the second bar into quarters.
    expect(offered(':8 3.3*6 | 3.3*8 |')).toBe('r*2');
    expect(offered(':8 3.3*6 | :8 3.3*8 |')).toBe('r.4');
    expect(offered(':8 3.3*6 | 3.3.8*8 |')).toBe('r.4');
    expect(offered(':8 3.3*6 |')).toBe('r.4');
    expect(offered(':8 3.3*7 | 3.3*8 |')).toBe('r.8');
    expect(offered(':4 3.3*3 3.3.16 :8 3.3 | 3.3*8 |')).toBeUndefined();
    expect(offered('3.3.4*3 | 3.3*4 |')).toBe('r.4');
    expect(offered('3.3*3 | 3.3*4 |')).toBe('r.4');
  });

  it('is not offered after a dot that waits for a number', () => {
    // alphaTab would read the r as the duration that belongs to the dot.
    expect(offered('\\voiceMode (barWise) \\voice 3.3.4*3 3.3.8*1 \\voice r.1 | r.1 |')).toBe('r.8');
    expect(offered('\\voiceMode (barWise) \\voice :4 3.3*2 3.3 . \\voice r.1 | r.1 |')).toBeUndefined();
  });

  it('PROPERTY: written after the bar, it makes the bar valid and breaks nothing else', () => {
    const seen = { short: 0, offered: 0, many: 0 };
    const texts = [...Array.from({ length: 1_500 }, (_, seed) => shortBars(seed)), ...Array.from({ length: 1_000 }, (_, seed) => generate(seed))];
    for (const alphatex of texts) {
      const before = check(alphatex);
      for (const problem of find(before, 'bar-too-short') as ErrorProblem[]) {
        seen.short++;
        const rest = offeredRest(problem.message);
        if (!rest) continue;
        seen.offered++;
        if (rest.includes('*')) seen.many++;
        const fixed = addedAfter(alphatex, problem, rest);
        const after = check(fixed);
        expect(after.errorCount, alphatex + '\n' + problem.message + '\n' + fixed).toBe(before.errorCount - 1);
      }
    }
    expect(seen.short).toBeGreaterThan(2_000);
    expect(seen.offered).toBeGreaterThan(500);
    expect(seen.many).toBeGreaterThan(50);
  });
});
