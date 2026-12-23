import { describe, expect, it } from 'vitest';
import { checked, expectCheck, find, only, textAt } from '../support/checked.js';

describe('rule 11: a score with nothing to play', () => {
  it.each(['', '   \n', '\\title "x"', '|', '| | |', '\\track "A" \\track "B"', ':4', '\\tempo 120 \\ts (3 4)', '\\simile simple |'])('%j is an error', (alphatex) => {
    expectCheck(alphatex, { errors: ['no-notes'] });
  });

  it('says that there is nothing to play and how a minimal score looks, without a position', () => {
    expect(checked('').errors).toEqual([
      {
        id: 'no-notes',
        severity: 'error',
        message:
          'The score has no note and no rest, so there is nothing to play. A minimal score is one bar such as "3.3.4*4 |": fret 3 on string 3 as a quarter note, four times, then a bar line.',
        see: ['basics'],
      },
    ]);
  });

  it('one rest is enough, and so is a single grace note as far as this rule goes', () => {
    expectCheck('r.1 |');
    expectCheck('3.3.8{gr} |', { errors: ['grace-only-voice'] });
  });
});

describe('rule 12: a track whose last bars are silent while another track plays there', () => {
  it('a shorter second track: one warning that names the track, the bars and who plays there', () => {
    const alphatex = '\\track "A" 3.3.4*4 | 3.3.4*4 | 3.3.4*4 | 3.3.4*4 |\n\\track "B" 3.3.4*4 | r.1 |';
    const problem = only(expectCheck(alphatex, { warnings: ['trailing-silence'] }), 'trailing-silence');
    expect(problem).toEqual({
      id: 'trailing-silence',
      severity: 'warning',
      message: 'Track 2 ("B") is silent in bars 3 to 4, while track 1 plays there. Write the missing bars, or fill them with whole rests (r.1) if the silence is meant.',
      where: { track: 2 },
      position: { start: { line: 2, col: 22, offset: 72 }, end: { line: 2, col: 27, offset: 77 } },
      excerpt: '  2 | \\track "B" 3.3.4*4 | r.1 |\n    |                      ^^^^^',
      see: [],
    });
    expect(textAt(alphatex, problem)).toBe('r.1 |');
  });

  it('quotes a long track name only up to 40 characters, and names at most five of the tracks that play', () => {
    const others = Array.from({ length: 8 }, (_, index) => '\\track "T' + index + '" 3.3.4*4 | 3.3.4*4 |').join('\n');
    const alphatex = others + '\n\\track "' + 'Long'.repeat(5_000) + '" 3.3.4*4 |';
    const problem = only(expectCheck(alphatex, { warnings: ['trailing-silence'] }), 'trailing-silence');
    expect(problem.message).toBe(
      'Track 9 ("' +
        'Long'.repeat(10) +
        '...(cut)") is silent in bar 2, while tracks 1, 2, 3, 4, 5 and 3 more play there. Write the missing bars, or fill them with whole rests (r.1) if the silence is meant.',
    );
  });

  it('a shorter first track', () => {
    const problem = only(expectCheck('\\track "A" 3.3.4*4 | \\track "B" 3.3.4*4 | 3.3.4*4 |', { warnings: ['trailing-silence'] }), 'trailing-silence');
    expect(problem.where).toEqual({ track: 1 });
    expect(problem.message).toContain('Track 1 ("A") is silent in bar 2, while track 2 plays there.');
  });

  it('a track with nothing at all', () => {
    const alphatex = '\\track "A" 3.3.4*4 | 3.3.4*4 | \\track "B" | |';
    const problem = only(expectCheck(alphatex, { warnings: ['trailing-silence'] }), 'trailing-silence');
    expect(problem.message).toBe('Track 2 ("B") has no note and no rest at all, while track 1 plays in bars 1 to 2. Write its bars, or remove the track.');
    expect(textAt(alphatex, problem)).toBe('|');
  });

  it('names a track without a name by its number alone', () => {
    const problem = only(expectCheck('\\track 3.3.4*4 | 3.3.4*4 | \\track 3.3.4*4 |', { warnings: ['trailing-silence'] }), 'trailing-silence');
    expect(problem.message).toContain('Track 2 is silent in bar 2, while track 1 plays there.');
  });

  it('gives one warning per silent track and names every track that plays in the silent bars', () => {
    const report = expectCheck('\\track "A" 3.3.4*4 | 3.3.4*4 | 3.3.4*4 | \\track "B" 3.3.4*4 | \\track "C" 3.3.4*4 | 3.3.4*4 |', {
      warnings: ['trailing-silence', 'trailing-silence'],
    });
    expect(find(report, 'trailing-silence').map((problem) => [problem.where, problem.message.split('. ')[0]])).toEqual([
      [{ track: 2 }, 'Track 2 ("B") is silent in bars 2 to 3, while tracks 1 and 3 play there'],
      [{ track: 3 }, 'Track 3 ("C") is silent in bar 3, while track 1 plays there'],
    ]);
  });

  it('names as playing only the tracks that go on after the silent one stops', () => {
    const report = checked('\\track "A" 3.3.4*4 | 3.3.4*4 | 3.3.4*4 | 3.3.4*4 | \\track "B" 3.3.4*4 | 3.3.4*4 | \\track "C" 3.3.4*4 | 3.3.4*4 |');
    expect(find(report, 'trailing-silence').map((problem) => problem.message.split('.')[0])).toEqual([
      'Track 2 ("B") is silent in bars 3 to 4, while track 1 plays there',
      'Track 3 ("C") is silent in bars 3 to 4, while track 1 plays there',
    ]);
  });

  it('in the silent track a rest counts as content, so tracks of equal length give no warning', () => {
    expectCheck('\\track "A" 3.3.4*4 | 3.3.4*4 | \\track "B" 3.3.4*4 | r.1 |');
  });

  it('in the other track a rest alone does not count: nobody plays there', () => {
    expectCheck('\\track "A" 3.3.4*4 | r.1 | \\track "B" 3.3.4*4 |');
    // Only bar 2 is reported: in bar 3 track A rests as well.
    const problem = only(expectCheck('\\track "A" 3.3.4*4 | 3.3.4*4 | r.1 | \\track "B" 3.3.4*4 |', { warnings: ['trailing-silence'] }), 'trailing-silence');
    expect(problem.message).toContain('Track 2 ("B") is silent in bar 2, while track 1 plays there.');
  });

  it('a simile bar counts on both sides: as content of the silent track, and as playing in the other', () => {
    expectCheck('\\track "A" 3.3.4*4 | 3.3.4*4 | \\track "B" 3.3.4*4 | \\simile simple |');
    const problem = only(expectCheck('\\track "A" 3.3.4*4 | \\simile simple | \\track "B" 3.3.4*4 |', { warnings: ['trailing-silence'] }), 'trailing-silence');
    expect(problem.message).toContain('Track 2 ("B") is silent in bar 2, while track 1 plays there.');
  });

  it('staves within one track are not compared: the track counts as a whole', () => {
    const alphatex = '\\track "A" 3.3.4*4 | 3.3.4*4 | 3.3.4*4 |\n\\track "P" \\staff {score} C4.1 | C4.1 | \\staff {score} C3.1 |';
    const problem = only(expectCheck(alphatex, { warnings: ['trailing-silence'] }), 'trailing-silence');
    expect(problem.where).toEqual({ track: 2 });
    expect(problem.message).toContain('Track 2 ("P") is silent in bar 3, while track 1 plays there.');
    expect(textAt(alphatex, problem)).toBe('\\staff {score} C3.1 |');
    // The longer staff of the other track counts for that track.
    expectCheck('\\track "A" 3.3.4*4 | 3.3.4*4 |\n\\track "P" \\staff {score} C4.1 | \\staff {score} C3.1 | C3.1 |');
  });

  it('AS WORDED: a short second staff in a score with one track gives no warning ("another track")', () => {
    // Pins the wording of the rule: only tracks are compared.
    expectCheck('\\track "P" \\staff {score} C4.1 | C4.1 | C4.1 | \\staff {score} C3.1 |');
  });

  it('a voice that ends early is not a warning as long as another voice of the track plays', () => {
    expectCheck('\\track "A" \\voice 3.3.4*4 | 3.3.4*4 | \\voice 5.4.1 | \\track "B" 3.3.4*4 | 3.3.4*4 |');
  });

  it('points at the \\track tag of a track that has no bar of its own in the text', () => {
    const alphatex = '\\track "A" 3.3.4*4 | 3.3.4*4 | \\track "B" \\track "C" 3.3.4*4 | 3.3.4*4 |';
    const problem = only(expectCheck(alphatex, { warnings: ['trailing-silence'] }), 'trailing-silence');
    expect(problem.where).toEqual({ track: 2 });
    expect(textAt(alphatex, problem)).toBe('\\track "B"');
  });

  it('two silent tracks and nobody playing: nothing to warn about', () => {
    expectCheck('\\track "A" r.1 | \\track "B" r.1 | r.1 |');
  });
});
