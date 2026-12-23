import { describe, expect, it } from 'vitest';
import { all, checked, expectCheck, find, only, textAt } from '../support/checked.js';

describe('rules 13 and 14 stay quiet', () => {
  const quiet: Record<string, string> = {
    'track 1 writes \\ts (3 4), track 2 writes none': '\\track "A" \\ts (3 4) 3.3.4*3 | 3.3.4*3 | \\track "B" 3.3.4*3 | 3.3.4*3 |',
    'track 1 changes mid-score, track 2 restates nothing': '\\track "A" \\ts (3 4) 3.3.4*3 | 3.3.4*3 | \\ts (4 4) 3.3.4*4 | 3.3.4*4 | \\track "B" 3.3.2{d} | 3.3.2{d} | 3.3.1 | 3.3.1 |',
    'both tracks restate the same signatures': '\\track "A" \\ts (3 4) 3.3.4*3 | 3.3.4*3 | \\ts (4 4) 3.3.4*4 | 3.3.4*4 | \\track "B" \\ts (3 4) 3.3.2{d} | 3.3.2{d} | \\ts (4 4) 3.3.1 | 3.3.1 |',
    'track 2 restates only the initial signature while track 1 changes later': '\\track "A" \\ts (3 4) 3.3.4*3 | 3.3.4*3 | \\ts (4 4) 3.3.4*4 | 3.3.4*4 | \\track "B" \\ts (3 4) 3.3.2{d} | 3.3.2{d} | 3.3.1 | 3.3.1 |',
    'track 2 restates the signature in every bar': '\\track "A" \\ts (3 4) 3.3.4*3 | 3.3.4*3 | \\track "B" \\ts (3 4) 3.3.2{d} | \\ts (3 4) 3.3.2{d} |',
    '\\ts common and \\ts (4 4) are the same length': '\\track "A" \\ts common 3.3.4*4 | \\track "B" \\ts (4 4) 3.3.1 |',
    'staves of one track, second staff restates': '\\track "P" \\staff {score} \\ts (3 4) C4.4*3 | C4.4*3 | \\staff {score} \\ts (3 4) C3.2{d} | C3.2{d} |',
    'voice sections, voice 2 restates': '\\voice \\ts (3 4) 3.3.4*3 | 3.3.4*3 | \\voice \\ts (3 4) 5.4.2{d} | 5.4.2{d} |',
    'barWise, signature written in voice 2 of the bar': '\\voiceMode barWise \\voice 3.3.4*3 \\voice \\ts (3 4) 5.4.2{d} | \\voice 3.3.4*3 \\voice 5.4.2{d} |',
    'with beat multipliers': '\\ts (6 8) 3.3.8*6 | 3.3.8*3 3.3.4{d} | \\ts (2 4) 3.3.16*8 |',
    'a score that writes no signature at all': '\\track "A" 3.3.4*4 | 3.3.4*4 | \\track "B" 3.3.1 | 3.3.1 |',
    '\\ts (3.7 4) is cut to 3/4, as alphaTab cuts it': '\\track "A" \\ts (3.7 4) 3.3.4*3 | \\track "B" \\ts (3 4) 3.3.2{d} |',
  };

  it.each(Object.entries(quiet))('%s', (_name, alphatex) => {
    expectCheck(alphatex);
  });
});

describe('rule 13: two different time signatures written for the same bar', () => {
  it('names the bar, both signatures and both places, and says from where lengths are not checked', () => {
    const alphatex = '\\track "A" \\ts (4 4) 3.3.4*4 | 3.3.4*4 |\n\\track "B" \\ts (3 4) 3.3.4*3 | 3.3.4*3 |';
    // And no length errors, although track 1 no longer fits.
    const problem = only(expectCheck(alphatex, { errors: ['ts-conflict'] }), 'ts-conflict');
    expect(problem).toEqual({
      id: 'ts-conflict',
      severity: 'error',
      message:
        'Bar 1 has two different time signatures: 4/4 in track 1 (line 1, column 12) and 3/4 in track 2 (line 2, column 12). All tracks share one time signature per bar: write it once, where the bar is written first, or write the same one everywhere. From bar 1 on, bar lengths are not checked until a time signature is written again without conflict.',
      where: { track: 2, staff: 1, bar: 1 },
      position: { start: { line: 2, col: 12, offset: 52 }, end: { line: 2, col: 21, offset: 61 } },
      excerpt: '  2 | \\track "B" \\ts (3 4) 3.3.4*3 | 3.3.4*3 |\n    |            ^^^^^^^^^',
      see: ['\\ts'],
    });
    expect(textAt(alphatex, problem)).toBe('\\ts (3 4)');
  });

  it('in a later bar; the bars before it are still measured', () => {
    const report = expectCheck('\\track "A" 3.3.4*3 | \\ts (3 4) 3.3.4*3 | \\track "B" 3.3.4*4 | \\ts (2 4) 3.3.4*2 |', { errors: ['bar-too-short', 'ts-conflict'] });
    expect(only(report, 'ts-conflict').message).toContain('Bar 2 has two different time signatures: 3/4 in track 1');
    expect(only(report, 'ts-conflict').message).toContain('From bar 2 on, bar lengths are not checked');
    expect(only(report, 'bar-too-short').where).toEqual({ track: 1, staff: 1, bar: 1, voice: 1 });
  });

  it('also for two signatures in the same bar of one track, or of two staves, and names the staff', () => {
    expectCheck('\\ts (3 4) \\ts (2 4) 3.3.4*2 |', { errors: ['ts-conflict'] });
    const report = expectCheck('\\track "P" \\staff {score} \\ts (3 4) C4.2{d} | \\staff {score} \\ts (4 4) C3.1 |', { errors: ['ts-conflict'] });
    expect(only(report, 'ts-conflict').message).toContain('3/4 in track 1 (line 1, column 27) and 4/4 in track 1, staff 2 (line 1, column 62)');
    expect(only(report, 'ts-conflict').where).toEqual({ track: 1, staff: 2, bar: 1 });
  });

  it('reports the first signature that differs from the first one written, once per bar', () => {
    const alphatex = '\\track "A" \\ts (4 4) 3.3.4*4 | \\track "B" \\ts (4 4) 3.3.4*4 | \\track "C" \\ts (3 4) 3.3.4*3 | \\track "D" \\ts (2 4) 3.3.4*2 |';
    const problem = only(expectCheck(alphatex, { errors: ['ts-conflict'] }), 'ts-conflict');
    expect(problem.where).toEqual({ track: 3, staff: 1, bar: 1 });
    expect(textAt(alphatex, problem)).toBe('\\ts (3 4)');
  });

  it('reads \\ts common as 4/4, and a signature with a 1 in it like any other', () => {
    const start = (alphatex: string) => only(checked(alphatex), 'ts-conflict').message.split(' (')[0];
    expect(start('\\track "A" \\ts common 3.3.4*4 | \\track "B" \\ts (3 4) 3.3.4*3 |')).toBe('Bar 1 has two different time signatures: 4/4 in track 1');
    expect(start('\\track "A" \\ts (1 4) 3.3.4 | \\track "B" \\ts (4 4) 3.3.4*4 |')).toBe('Bar 1 has two different time signatures: 1/4 in track 1');
    expect(start('\\track "A" \\ts (4 1) 3.3.1*4 | \\track "B" \\ts (4 4) 3.3.4*4 |')).toBe('Bar 1 has two different time signatures: 4/1 in track 1');
  });

  it('is still found when alphaTab reports a semantic error elsewhere', () => {
    expectCheck('\\track "A" \\ts (4 4) 3.3.4*4 | \\track "B" \\ts (3 4) 3.9.4*3 |', { errors: ['ts-conflict'], atErrors: ['AT208'], stage: 'semantic-error' });
  });

  it('a signature that alphaTab itself rejects is not taken for a second signature', () => {
    for (const rejected of ['(4 0)', '(0 4)', '(4 -4)', '(-3 4)']) {
      const report = checked('\\track "A" \\ts ' + rejected + ' 3.3.4*4 | \\track "B" \\ts (4 4) 3.3.4*4 |');
      expect([report.stage, report.checks.signatureConflicts], rejected).toEqual(['semantic-error', 'whole-text']);
      expect(all(report).map((problem) => problem.id), rejected).toEqual(['AT211']);
    }
  });
});

describe('rule 15: which bar lengths were not checked', () => {
  const lengths = (alphatex: string) => {
    const { barLengths, uncheckedBars } = checked(alphatex).checks;
    return [barLengths, uncheckedBars];
  };

  it('after a conflict: from that bar up to the next signature without one', () => {
    const conflict = '\\track "A" 3.3.4*4 | \\ts (3 4) 3.3.4*3 | 3.3.4*3 | \\ts (4 4) 3.3.4*4 | \\track "B" 3.3.4*4 | \\ts (6 8) 3.3.4*3 | 3.3.4*3 | 3.3.4*4 |';
    expect(lengths(conflict)).toEqual(['in-part', [{ from: 2, to: 3 }]]);
    expect(lengths('\\track "A" 3.3.4*4 | \\ts (3 4) 3.3.4*3 | \\track "B" 3.3.4*4 | \\ts (6 8) 3.3.4*3 |')).toEqual(['in-part', [{ from: 2, to: 2 }]]);
  });

  it('after both, in the order of the bars', () => {
    const both = '\\track ("A") 3.3.1 | 3.3.2{d} | 3.3.1 | \\ts (3 4) 3.3.2{d} | \\track ("B") 3.3.1 | \\ts (3 4) 3.3.2{d} | 3.3.2{d} | \\ts (4 4) 3.3.1 |';
    expect(checked(both).errors.map((problem) => problem.id)).toEqual(expect.arrayContaining(['ts-not-applied', 'ts-conflict']));
    expect(lengths(both)).toEqual(['in-part', [{ from: 3, to: 4 }]]);
  });

  it('for a signature that is not applied: its bars, in every run of them', () => {
    const lost = '\\track "A" 3.3.1 | 3.3.2{d} | 3.3.2{d} | \\ts (4 4) 3.3.1 | 3.3.1 | 3.3.1 | \\track "B" 3.3.1 | \\ts (3 4) 3.3.2{d} | 3.3.2{d} | \\ts (4 4) 3.3.1 | \\ts (2 4) 3.3.2 | 3.3.2 |';
    expect(lengths(lost)).toEqual(['in-part', [{ from: 3, to: 3 }, { from: 6, to: 6 }]]);
  });

  it('none when every signature is certain, and none are named when the lengths were not checked at all', () => {
    expect(lengths('3.3.4*4 | 3.3.4*3 |')).toEqual(['ran', undefined]);
    expect(lengths('3.9.4 |')).toEqual(['not-run', undefined]);
  });
});

describe('rule 14: a written time signature that alphaTab does not apply', () => {
  it('names the place where the bar is written first, and written there the signature is applied', () => {
    const place = (alphatex: string) => / is written first: in ([^(]*?) \(line (\d+), column (\d+)\)\. /.exec(only(checked(alphatex), 'ts-not-applied').message);
    const cases: [where: string, alphatex: string][] = [
      ['track 1, staff 1', '\\track "A" 3.3.1 | 3.3.2{d} | 3.3.2{d} | \\track "B" 3.3.1 | \\ts (3 4) 3.3.2{d} | 3.3.2{d} |'],
      // The written signature stands in the first track already.
      ['track 1, staff 1', '\\track "A" \\staff 3.3.1 | 3.3.2{d} | 3.3.2{d} | \\staff 3.3.1 | \\ts (3 4) 3.3.2{d} | 3.3.2{d} |'],
      ['track 1, staff 1', '\\voice 3.3.1 | \\tempo (90) 3.3.2{d} | 3.3.2{d} | \\voice 3.3.1 | \\ts (3 4) 3.3.2{d} | 3.3.2{d} |'],
      // The first track is too short to hold the bar.
      ['track 2, staff 1', '\\track "A" 3.3.1 | \\track "B" 3.3.1 | 3.3.2{d} | 3.3.2{d} | \\track "C" 3.3.1 | \\ts (3 4) 3.3.2{d} | 3.3.2{d} |'],
      ['track 1, staff 2', '\\staff 3.3.1 | \\staff 3.3.1 | 3.3.2{d} | 3.3.2{d} | \\track "B" 3.3.1 | \\ts (3 4) 3.3.2{d} | 3.3.2{d} |'],
      ['track 1, staff 1, voice 2', '\\voice 3.3.1 | 3.3.1 | \\voice 3.3.1 | 3.3.1 | 3.3.2{d} | 3.3.2{d} | \\track "B" 3.3.1 | 3.3.1 | \\ts (3 4) 3.3.2{d} | 3.3.2{d} |'],
      ['track 1, staff 1', '\\track "A" 3.3.1 | | 3.3.2{d} | \\track "B" 3.3.1 | \\ts (3 4) 3.3.2{d} | 3.3.2{d} |'],
    ];
    for (const [where, alphatex] of cases) {
      const [, named, line, column] = place(alphatex) || [];
      expect([named, line], alphatex).toEqual([where, '1']);
      const at = Number(column) - 1;
      const fixed = alphatex.slice(0, at) + '\\ts (3 4) ' + alphatex.slice(at);
      expect(checked(fixed).errors, fixed).toEqual([]);
    }
  });

  it('names the \\ts, the bars that keep the old signature, and what to do', () => {
    const alphatex = '\\track "A" 3.3.4*4 | 3.3.4*3 | 3.3.4*3 | 3.3.4*3 |\n\\track "B" 3.3.4*4 | \\ts (3 4) 3.3.4*3 | 3.3.4*3 | 3.3.4*3 |';
    const problem = only(expectCheck(alphatex, { errors: ['ts-not-applied'] }), 'ts-not-applied');
    expect(problem).toEqual({
      id: 'ts-not-applied',
      severity: 'error',
      message:
        'Bars 3 to 4: the time signature 3/4, written in track 2, bar 2 (line 2, column 22), is not applied there: alphaTab keeps 4/4. A time signature only carries on into bars that do not exist yet when it is read, and an earlier track, staff or voice had already created these bars. Write \\ts (3 4) where bar 2 is written first: in track 1, staff 1 (line 1, column 22). Bar lengths are not checked in bars 3 to 4.',
      where: { track: 2, staff: 1, bar: 3 },
      position: { start: { line: 2, col: 22, offset: 72 }, end: { line: 2, col: 31, offset: 81 } },
      excerpt: '  2 | \\track "B" 3.3.4*4 | \\ts (3 4) 3.3.4*3 | 3.3.4*3 | 3.3.4*3 |\n    |                      ^^^^^^^^^',
      see: ['\\ts'],
    });
    expect(textAt(alphatex, problem)).toBe('\\ts (3 4)');
  });

  it('the initial signature written only in track 2: one bar keeps the default', () => {
    const report = expectCheck('\\track "A" 3.3.4*3 | 3.3.4*3 | \\track "B" \\ts (3 4) 3.3.4*3 | 3.3.4*3 |', { errors: ['ts-not-applied'] });
    expect(only(report, 'ts-not-applied').message).toContain('Bar 2: the time signature 3/4, written in track 2, bar 1 (line 1, column 43), is not applied there: alphaTab keeps 4/4.');
    expect(only(report, 'ts-not-applied').message).toContain('Bar lengths are not checked in bar 2.');
    expect(only(report, 'ts-not-applied').where).toEqual({ track: 2, staff: 1, bar: 2 });
  });

  it('for a later staff and for a later voice section, which behave like a later track', () => {
    const staves = expectCheck('\\track "P" \\staff {score} C4.1 | C4.2{d} | C4.2{d} | \\staff {score} C3.1 | \\ts (3 4) C3.2{d} | C3.2{d} |', { errors: ['ts-not-applied'] });
    expect(only(staves, 'ts-not-applied').where).toEqual({ track: 1, staff: 2, bar: 3 });
    expectCheck('\\voice 3.3.4*4 | 3.3.4*3 | 3.3.4*3 | \\voice 5.4.1 | \\ts (3 4) 5.4.2{d} | 5.4.2{d} |', { errors: ['ts-not-applied'] });
  });

  it('two changes that are both lost give two problems, each with its own bars', () => {
    const report = expectCheck(
      '\\track "A" 3.3.4*4 | 3.3.4*3 | 3.3.4*4 | 3.3.4*2 | 3.3.4*4 | 3.3.4*4 |\n\\track "B" 3.3.1 | \\ts (3 4) 3.3.2{d} | 3.3.2{d} | \\ts (2 4) 3.3.2 | 3.3.2 | 3.3.2 |',
      { errors: ['ts-not-applied', 'ts-not-applied'] },
    );
    expect(find(report, 'ts-not-applied').map((problem) => problem.message.split(',')[0])).toEqual(['Bar 3: the time signature 3/4', 'Bars 5 to 6: the time signature 2/4']);
  });

  it('GAP, by the rule as worded: a change only in track 2 is silent when it happens to be applied', () => {
    // Pins a known gap. Last bar: nothing after it could have kept the old signature.
    expectCheck('\\track "A" 3.3.4*4 | 3.3.4*3 | \\track "B" 3.3.4*4 | \\ts (3 4) 3.3.4*3 |');
    // Track 2 is longer and creates the later bars itself.
    expectCheck('\\track "A" 3.3.4*4 | 3.3.4*3 | \\track "B" 3.3.4*4 | \\ts (3 4) 3.3.4*3 | 3.3.4*3 | 3.3.4*3 |', { warnings: ['trailing-silence'] });
  });
});

describe('rule 15: after rule 13 or 14, bar lengths are not checked until a signature is written again', () => {
  it('bars with a signature that is not applied get no length errors, other bars still do', () => {
    const report = expectCheck('\\track "A" 3.3.4*4 | 3.3.4*3 | 3.3.4*3 | 3.3.4*9 |\n\\track "B" 3.3.4*4 | \\ts (3 4) 3.3.4*3 | 3.3.4*3 | \\ts (4 4) 3.3.4*4 |', {
      errors: ['ts-not-applied', 'bar-too-long'],
    });
    expect(only(report, 'bar-too-long').where?.bar).toBe(4);
    expect(only(report, 'ts-not-applied').message).toContain('Bar lengths are not checked in bar 3.');
  });

  it('after a conflict nothing is measured until a signature is written again without conflict', () => {
    // Bar 1: conflict. Bar 2: track B has 3 quarters in a 4/4 bar, not reported. Bar 3: both write 3/4, measured again.
    const alphatex = '\\track "A" \\ts (4 4) 3.3.4*4 | 3.3.4*4 | \\ts (3 4) 3.3.4*2 |\n\\track "B" \\ts (3 4) 3.3.4*3 | 3.3.4*3 | \\ts (3 4) 3.3.4*3 |';
    const report = expectCheck(alphatex, { errors: ['ts-conflict', 'bar-too-short'] });
    expect(only(report, 'bar-too-short').where).toEqual({ track: 1, staff: 1, bar: 3, voice: 1 });
  });

  it('LIMIT: one conflict in bar 1 with no later signature silences every length error of the score', () => {
    // Pins the price of rule 15: bars 2 and 3 of track A are wrong in any signature, and nothing says so.
    expectCheck('\\track "A" \\ts (4 4) 3.3.4*4 | 3.3.4*9 | 3.3.4 |\n\\track "B" \\ts (3 4) 3.3.4*3 | 3.3.4*3 | 3.3.4*3 |', { errors: ['ts-conflict'] });
  });

  it('a pickup bar with a conflict gets no pickup length errors either', () => {
    expectCheck('\\track "A" \\ts (4 4) \\ac 3.3.4 | 3.3.4*4 |\n\\track "B" \\ts (3 4) \\ac 3.3.4*2 | 3.3.4*4 |', { errors: ['ts-conflict'] });
    expectCheck('\\track "A" \\ts (4 4) \\ac 3.3.4*5 | 3.3.4*4 |\n\\track "B" \\ts (3 4) \\ac 3.3.4*5 | 3.3.4*4 |', { errors: ['ts-conflict'] });
    // The same bar without the conflict: the two pickup voices differ.
    expectCheck('\\track "A" \\ts (4 4) \\ac 3.3.4 | 3.3.4*4 |\n\\track "B" \\ac 3.3.4*2 | 3.3.4*4 |', { errors: ['pickup-voices-differ'] });
  });

  it('a grace-only voice is still reported in a bar whose lengths are not checked', () => {
    expectCheck('\\track "A" \\ts (4 4) 3.3.4*4 |\n\\track "B" \\ts (3 4) 3.3.8{gr} |', { errors: ['ts-conflict', 'grace-only-voice'] });
  });
});

describe('quirks of alphaTab that the time signature rules meet', () => {
  it('a signature written before a \\track tag belongs to a new bar of the previous track', () => {
    // alphaTab puts "\ts (3 4)" into a new bar 3 of track A, so tracks A and B get a third, empty bar.
    const report = expectCheck('\\track "A" 3.3.4*4 | 3.3.4*4 | \\ts (3 4) \\track "B" 3.3.4*3 | 3.3.4*3 |', { errors: ['bar-too-short', 'bar-too-short'] });
    expect(report.errors.map((problem) => [problem.where?.track, problem.where?.bar])).toEqual([
      [2, 1],
      [2, 2],
    ]);
  });

  it('a signature written mid-bar starts a new bar and applies from there', () => {
    const report = expectCheck('3.3.4*2 \\ts (3 4) 3.3.4*3 | 3.3.4*3 |', { errors: ['bar-too-short'] });
    expect(report.errors[0]?.message).toContain('cut the bar in two at \\ts (line 1, column 9)');
  });

  it('an empty last bar with a signature change is trimmed from the score and reports nothing', () => {
    const report = checked('3.3.4*4 | \\ts (3 4) |');
    expect(report.valid).toBe(true);
    expect(report.summary?.timeSignatures).toEqual([
      { fromBar: 1, signature: '4/4' },
      { fromBar: 2, signature: '3/4' },
    ]);
  });
});
