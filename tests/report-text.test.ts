import { describe, expect, it } from 'vitest';
import { check } from '#dist/engine/check/check.js';
import type { ChecksRun, Problem, ScoreCoverage, TextCoverage, ValidationReport } from '#dist/shapes.js';
import { closingOf } from '#dist/tools/closing.js';
import { reportText } from '#dist/tools/report-text.js';

const allRan: ChecksRun = { values: 'whole-text', signatureConflicts: 'whole-text', signatureApplied: 'ran', barLengths: 'ran', wholeScore: 'ran' };
const noScore: ChecksRun = { values: 'whole-text', signatureConflicts: 'whole-text', signatureApplied: 'not-run', barLengths: 'not-run', wholeScore: 'not-run' };
const summary = { tracks: ['Guitar'], bars: 2, timeSignatures: [{ fromBar: 1, signature: '4/4' }] };
const valid: ValidationReport = { stage: 'parsed', valid: true, errors: [], warnings: [], errorCount: 0, warningCount: 0, checks: allRan, summary };

const at = (line: number, col: number, offset: number) => ({ line, col, offset });
const error = (message: string, more: Partial<Problem> = {}): Problem & { severity: 'error' } => ({ id: 'no-notes', severity: 'error', message, see: [], ...more }) as Problem & { severity: 'error' };
const warning = (message: string): Problem & { severity: 'warning' } => ({ id: 'fret-above-30', severity: 'warning', message, see: [] });
const invalid = (errors: (Problem & { severity: 'error' })[], more: Partial<ValidationReport> = {}): ValidationReport =>
  ({ ...valid, valid: false, errors, errorCount: errors.length, ...more }) as ValidationReport;

const lines = (report: ValidationReport) => reportText(report).split('\n');
const lastLine = (report: ValidationReport) => lines(report).at(-1);

describe('the worked example of the specification', () => {
  it('reads exactly as written there', () => {
    const alphatex = '\\title "Riff"\n\\track "Guitar"\n\\ts (4 4)\n3.3.4 5.3.4 7.3.4 |\n:8 3.3 5.3 7.3 5.3 3.3 5.3 7.3 5.3 |';
    expect(reportText(check(alphatex))).toBe(
      [
        'INVALID: 1 error, 0 warnings. 1 track (Guitar), 2 bars, 4/4.',
        '',
        'error bar-too-short at line 4, column 1 (track 1, staff 1, bar 1, voice 1)',
        '  The notes and rests add up to 3/4, but the bar is 4/4. Add 1/4, for example the rest r.4.',
        '  If this bar is meant as a pickup, write \\ac at its start.',
        '  4 | 3.3.4 5.3.4 7.3.4 |',
        '    | ^^^^^^^^^^^^^^^^^',
        '  see: durations, \\ac',
        '',
        'All checks ran. Fix the error and call alphatex_validate again.',
      ].join('\n'),
    );
  });
});

describe('the first line', () => {
  it('gives the verdict and the counts, in singular and plural', () => {
    expect(lines(valid)[0]).toBe('VALID: 0 errors, 0 warnings. 1 track (Guitar), 2 bars, 4/4.');
    expect(lines({ ...valid, warnings: [warning('w')], warningCount: 1 })[0]).toMatch(/^VALID: 0 errors, 1 warning\. /);
    expect(lines(invalid([error('a'), error('b')], { warningCount: 2, warnings: [warning('w'), warning('x')] }))[0]).toMatch(/^INVALID: 2 errors, 2 warnings\. /);
    expect(lines(invalid([error('a')]))[0]).toMatch(/^INVALID: 1 error, 0 warnings\. /);
  });

  it('counts the problems that are not listed too', () => {
    expect(lines(invalid([error('a')], { errorCount: 40, warningCount: 7 }))[0]).toMatch(/^INVALID: 40 errors, 7 warnings\. /);
  });

  it('sums up the score: tracks with their names, bars, and every time signature with the bar it starts in', () => {
    const two = { tracks: ['Guitar', ''], bars: 1, timeSignatures: [{ fromBar: 1, signature: '3/4' }] };
    expect(lines({ ...valid, summary: two })[0]).toBe('VALID: 0 errors, 0 warnings. 2 tracks (Guitar, unnamed), 1 bar, 3/4.');
    const changes = { tracks: ['A'], bars: 9, timeSignatures: [{ fromBar: 1, signature: '4/4' }, { fromBar: 5, signature: '3/4' }, { fromBar: 8, signature: '6/8' }] };
    expect(lines({ ...valid, summary: changes })[0]).toBe('VALID: 0 errors, 0 warnings. 1 track (A), 9 bars, 4/4, 3/4 from bar 5, 6/8 from bar 8.');
  });

  it('sums up a score with nothing in it', () => {
    expect(lines(invalid([error('a')], { summary: { tracks: [], bars: 0, timeSignatures: [] } }))[0]).toBe('INVALID: 1 error, 0 warnings. 0 tracks, 0 bars.');
  });

  it('names five tracks and five time signatures at most, and cuts a long name, so that the line does not grow with the score', () => {
    const many = {
      tracks: ['N'.repeat(500), ...Array.from({ length: 49 }, (_, index) => 'T' + index)],
      bars: 4_000,
      timeSignatures: Array.from({ length: 4_000 }, (_, index) => ({ fromBar: index + 1, signature: (index % 7) + 1 + '/4' })),
    };
    expect(lines({ ...valid, summary: many })[0]).toBe(
      'VALID: 0 errors, 0 warnings. 50 tracks (' + 'N'.repeat(40) + '...(cut), T0, T1, T2, T3 and 45 more), 4000 bars, 1/4, 2/4 from bar 2, 3/4 from bar 3, 4/4 from bar 4, 5/4 from bar 5 and 3995 more changes.',
    );
    const six = { ...many, tracks: ['a', 'b', 'c', 'd', 'e', 'f'], timeSignatures: many.timeSignatures.slice(0, 6) };
    expect(lines({ ...valid, summary: six })[0]).toContain('6 tracks (a, b, c, d, e and 1 more), 4000 bars, 1/4, 2/4 from bar 2, 3/4 from bar 3, 4/4 from bar 4, 5/4 from bar 5 and 1 more change.');
    const five = { ...many, tracks: ['a', 'b', 'c', 'd', 'e'], timeSignatures: many.timeSignatures.slice(0, 5) };
    expect(lines({ ...valid, summary: five })[0]).toContain('5 tracks (a, b, c, d, e), 4000 bars, 1/4, 2/4 from bar 2, 3/4 from bar 3, 4/4 from bar 4, 5/4 from bar 5.');
  });

  it('says that there is no summary when alphaTab built no score', () => {
    const report: ValidationReport = { stage: 'semantic-error', valid: false, errors: [error('a')], warnings: [], errorCount: 1, warningCount: 0, checks: noScore, summary: null };
    expect(lines(report)[0]).toBe('INVALID: 1 error, 0 warnings. No summary: alphaTab could not read the score.');
  });
});

describe('a listed problem', () => {
  const position = { start: at(4, 1, 40), end: at(4, 18, 57) };
  const excerpt = '  4 | 3.3.4 5.3.4 7.3.4 |\n    | ^^^^^^^^^^^^^^^^^';

  it('has its severity, id, position and place, then the message, the excerpt and the topics', () => {
    const problem = error('Too short.', { id: 'bar-too-short', where: { track: 1, staff: 2, bar: 3, voice: 4 }, position, excerpt, see: ['durations', '\\ac'] });
    expect(lines(invalid([problem])).slice(1, 8)).toEqual([
      '',
      'error bar-too-short at line 4, column 1 (track 1, staff 2, bar 3, voice 4)',
      '  Too short.',
      '  4 | 3.3.4 5.3.4 7.3.4 |',
      '    | ^^^^^^^^^^^^^^^^^',
      '  see: durations, \\ac',
      '',
    ]);
  });

  it('leaves out what it does not have: position, place, excerpt, topics', () => {
    expect(lines(invalid([error('No notes.')])).slice(1, 5)).toEqual(['', 'error no-notes', '  No notes.', '']);
    expect(lines(invalid([error('m', { where: { bar: 2 } })]))[2]).toBe('error no-notes (bar 2)');
    expect(lines(invalid([error('m', { where: { track: 2, voice: 1 } })]))[2]).toBe('error no-notes (track 2, voice 1)');
    expect(lines(invalid([error('m', { where: {} })]))[2]).toBe('error no-notes');
    expect(lines(invalid([error('m', { position, excerpt })]))[2]).toBe('error no-notes at line 4, column 1');
  });

  it('does not show the original text of alphaTab: that is for the structured content', () => {
    expect(reportText(invalid([error('ours', { id: 'AT208', original: 'theirs' })]))).not.toContain('theirs');
  });

  it('breaks a long message between words at 90 characters, and keeps the line breaks it has', () => {
    const words = Array.from({ length: 40 }, (_, index) => 'word' + index).join(' ');
    const [first, second, third, fourth] = lines(invalid([error(words + '\nSignatures:\n(Number)')])).slice(3);
    expect(first).toBe('  ' + words.slice(0, 87));
    expect(first?.endsWith(' word13')).toBe(true);
    expect(second?.startsWith('  word14 ')).toBe(true);
    expect(lines(invalid([error(words + '\nSignatures:\n(Number)')])).slice(6, 9)).toEqual(['  Signatures:', '  (Number)', '']);
    expect([third, fourth].every((line) => (line ?? '').length <= 92)).toBe(true);
  });

  it('fits a line of exactly 90 characters, and puts a word that is longer than a line on a line of its own', () => {
    const exact = 'a'.repeat(44) + ' ' + 'b'.repeat(45);
    expect(lines(invalid([error(exact + ' c')])).slice(3, 5)).toEqual(['  ' + exact, '  c']);
    // One character more, the space between the two words included, does not fit.
    expect(lines(invalid([error('a'.repeat(45) + ' ' + 'b'.repeat(45))])).slice(3, 5)).toEqual(['  ' + 'a'.repeat(45), '  ' + 'b'.repeat(45)]);
    const long = 'x'.repeat(120);
    expect(lines(invalid([error('start ' + long + ' end')])).slice(3, 6)).toEqual(['  start', '  ' + long, '  end']);
  });

  it('lists the errors before the warnings, each as its own block', () => {
    const report = invalid([error('first'), error('second')], { warnings: [warning('third')], warningCount: 1 });
    expect(lines(report).filter((line) => /^(error|warning) /.test(line) || /^  [a-z]/.test(line))).toEqual(['error no-notes', '  first', 'error no-notes', '  second', 'warning fret-above-30', '  third']);
    expect(reportText(report)).toContain('  first\n\nerror no-notes\n  second\n\nwarning fret-above-30\n  third\n\n');
  });
});

describe('the problems that are not listed', () => {
  it('are counted in a line of their own, after the listed ones', () => {
    const report = invalid([error('a')], { errorCount: 10, warningCount: 3 });
    expect(lines(report).slice(-5)).toEqual(['  a', '', '... and 12 more problems (9 errors, 3 warnings) are not listed.', '', lastLine(report)]);
  });

  it('are what the counts say beyond the listed ones, for errors and for warnings', () => {
    const report = invalid([error('a')], { errorCount: 3, warnings: [warning('w')], warningCount: 3 });
    expect(reportText(report)).toContain('\n... and 4 more problems (2 errors, 2 warnings) are not listed.\n');
  });

  it('in the singular for one', () => {
    expect(reportText(invalid([error('a')], { warnings: [], warningCount: 1 }))).toContain('\n... and 1 more problem (0 errors, 1 warning) is not listed.\n');
    expect(reportText(invalid([error('a')], { errorCount: 2 }))).toContain('\n... and 1 more problem (1 error, 0 warnings) is not listed.\n');
  });

  it('no such line when everything is listed', () => {
    expect(reportText(invalid([error('a')]))).not.toContain('not listed');
  });
});

describe('the line about the checks', () => {
  it('everything ran, valid: says so, and names the next step', () => {
    expect(lines(valid).slice(-3)).toEqual(['', 'All checks ran.', 'Next: call alphatex_render to see the score.']);
  });

  it('everything ran, invalid: says so and asks for the fix, in singular or plural', () => {
    expect(lastLine(invalid([error('a')]))).toBe('All checks ran. Fix the error and call alphatex_validate again.');
    expect(lastLine(invalid([error('a')], { errorCount: 2 }))).toBe('All checks ran. Fix the errors and call alphatex_validate again.');
  });

  it('a syntax error: names what was not checked, how far the value rules got, and why more may be hidden', () => {
    const checks: ChecksRun = { values: 'before-first-error', signatureConflicts: 'before-first-error', signatureApplied: 'not-run', barLengths: 'not-run', wholeScore: 'not-run' };
    const report: ValidationReport = { stage: 'syntax-error', firstSyntaxError: at(3, 5, 30), valid: false, errors: [error('a'), error('b')], warnings: [], errorCount: 2, warningCount: 0, checks, summary: null };
    expect(lastLine(report)).toBe(
      'Not checked yet: bar lengths, time signatures, whole-score rules. Value rules cover only the text before line 3, column 5. alphaTab stops at some syntax errors, so later errors may still be hidden. Fix the errors above and call alphatex_validate again.',
    );
    expect(lastLine({ ...report, errors: [error('a')], errorCount: 1 })).toMatch(/hidden\. Fix the error above and call alphatex_validate again\.$/);
  });

  it('a semantic error, an exception and a text that was not read: each says why the score rules did not run', () => {
    const base = { valid: false as const, errors: [error('a')], warnings: [], errorCount: 1, warningCount: 0, summary: null };
    expect(lastLine({ ...base, stage: 'semantic-error', checks: noScore })).toBe(
      'Not checked yet: bar lengths, time signatures, whole-score rules. These checks need the score, and alphaTab builds none while it reports errors of its own. Fix the error above and call alphatex_validate again.',
    );
    expect(lastLine({ ...base, stage: 'exception', checks: noScore })).toBe(
      'Not checked yet: bar lengths, time signatures, whole-score rules. These checks need the score, and alphaTab failed before it built one. Fix the error above and call alphatex_validate again.',
    );
    const nothing: ChecksRun = { values: 'not-run', signatureConflicts: 'not-run', signatureApplied: 'not-run', barLengths: 'not-run', wholeScore: 'not-run' };
    expect(lastLine({ ...base, stage: 'not-read', checks: nothing })).toBe(
      'Not checked yet: bar lengths, time signatures, whole-score rules, value rules. The text was not read at all. Fix the error above and call alphatex_validate again.',
    );
  });

  it('a parsed score with a check that could not run: points to the error that says so', () => {
    const checks: ChecksRun = { ...allRan, signatureConflicts: 'not-run', signatureApplied: 'not-run' };
    expect(lastLine(invalid([error('a', { id: 'mapping-unverified' }), error('b')], { checks }))).toBe(
      'Not checked yet: time signatures. A check could not run on this score: an error above says which and why. Fix the errors above and call alphatex_validate again.',
    );
  });

  it('a score whose only errors are faults of the checker: there is nothing to fix in it', () => {
    const checks: ChecksRun = { ...allRan, signatureConflicts: 'not-run', signatureApplied: 'not-run' };
    const step = (...ids: Problem['id'][]) => closingOf(invalid(ids.map((id) => error('a', { id })), { checks })).nextStep;
    const nothing = 'No change of the score is known to remove a fault of the checker. Call alphatex_render to see whether the score looks right.';
    expect(step('mapping-unverified')).toBe(nothing);
    expect(step('mapping-unverified', 'checker-failure')).toBe(nothing);
    expect(step('mapping-unverified', 'no-notes')).toBe('Fix the errors above and call alphatex_validate again.');
    // An error that is not listed may be one that can be fixed.
    expect(closingOf(invalid([error('a', { id: 'checker-failure' })], { checks, errorCount: 2 })).nextStep).toBe('Fix the errors above and call alphatex_validate again.');
  });

  it('bar lengths that were not checked everywhere: names the bars', () => {
    const inPart = (...uncheckedBars: { from: number; to: number }[]) => lastLine(invalid([error('a')], { checks: { ...allRan, barLengths: 'in-part', uncheckedBars } }));
    expect(inPart({ from: 2, to: 5 })).toBe(
      'Not checked yet: the lengths of bars 2 to 5, because an error above leaves their time signature open. All other checks ran. Fix the error above and call alphatex_validate again.',
    );
    expect(inPart({ from: 3, to: 3 })).toMatch(/^Not checked yet: the lengths of bar 3, because /);
    expect(inPart({ from: 2, to: 5 }, { from: 8, to: 8 })).toMatch(/^Not checked yet: the lengths of bars 2 to 5 and bar 8, because /);
    expect(inPart(...Array.from({ length: 9 }, (_, index) => ({ from: 2 * index + 1, to: 2 * index + 1 })))).toMatch(/ of bar 1, bar 3, bar 5, bar 7, bar 9 and 4 more, because /);
    const andMore: ChecksRun = { ...allRan, wholeScore: 'not-run', barLengths: 'in-part', uncheckedBars: [{ from: 1, to: 2 }] };
    expect(lastLine(invalid([error('a')], { checks: andMore }))).toBe(
      'Not checked yet: whole-score rules. A check could not run on this score: an error above says which and why. Not checked yet: the lengths of bars 1 to 2, because an error above leaves their time signature open. Fix the error above and call alphatex_validate again.',
    );
  });

  it('in a real report after a conflict', () => {
    const report = check('\\track "A" 3.3.4*4 | \\ts (3 4) 3.3.4*3 | 3.3.4*4 | \\track "B" 3.3.4*4 | \\ts (4 4) 3.3.4*4 | 3.3.4*4 |');
    expect(reportText(report)).toContain('Not checked yet: the lengths of bars 2 to 3, because an error above leaves their time signature open.');
    expect(reportText(report)).not.toContain('All checks ran.');
  });

  it('names each check that did not run, in a fixed order', () => {
    const only = (checks: Partial<ChecksRun>) => lastLine(invalid([error('a')], { checks: { ...allRan, ...checks } }))?.split('. ')[0];
    expect(only({ barLengths: 'not-run' })).toBe('Not checked yet: bar lengths');
    expect(only({ signatureApplied: 'not-run' })).toBe('Not checked yet: time signatures');
    expect(only({ signatureConflicts: 'not-run' })).toBe('Not checked yet: time signatures');
    expect(only({ wholeScore: 'not-run' })).toBe('Not checked yet: whole-score rules');
    expect(only({ values: 'not-run' })).toBe('Not checked yet: value rules');
    expect(only({ values: 'not-run', wholeScore: 'not-run', barLengths: 'not-run' })).toBe('Not checked yet: bar lengths, whole-score rules, value rules');
  });

  it('says which rules cover only the text before the first syntax error, and where that is', () => {
    const report = (checks: Partial<ChecksRun>): ValidationReport => ({
      stage: 'syntax-error',
      firstSyntaxError: at(12, 7, 300),
      valid: false,
      errors: [error('a')],
      warnings: [],
      errorCount: 1,
      warningCount: 0,
      checks: { ...allRan, ...checks },
      summary: null,
    });
    expect(lastLine(report({ values: 'before-first-error' }))).toMatch(/^Value rules cover only the text before line 12, column 7\. alphaTab stops/);
    expect(lastLine(report({ signatureConflicts: 'before-first-error' }))).toMatch(/^Time signature conflicts cover only the text before line 12, column 7\. /);
    expect(lastLine(report({ values: 'before-first-error', signatureConflicts: 'before-first-error' }))).toMatch(/^Value rules and time signature conflicts cover only the text before line 12, column 7\. /);
    // Once the time signatures are named as not checked at all, their conflicts are not named a second time.
    expect(lastLine(report({ values: 'before-first-error', signatureConflicts: 'before-first-error', signatureApplied: 'not-run' }))).toMatch(
      /^Not checked yet: time signatures\. Value rules cover only the text before line 12, column 7\. /,
    );
  });

  it('never words a report as a clean bill while a check did not run in full: all 72 combinations', () => {
    const text: TextCoverage[] = ['whole-text', 'before-first-error', 'not-run'];
    const score: ScoreCoverage[] = ['ran', 'not-run'];
    let seen = 0;
    for (const values of text)
      for (const signatureConflicts of text)
        for (const signatureApplied of score)
          for (const barLengths of score)
            for (const wholeScore of score) {
              const checks: ChecksRun = { values, signatureConflicts, signatureApplied, barLengths, wholeScore };
              const complete = JSON.stringify(checks) === JSON.stringify(allRan);
              for (const report of [{ ...valid, checks }, invalid([error('a')], { checks })]) {
                const said = reportText(report);
                expect(said.includes('All checks ran.'), JSON.stringify(checks)).toBe(complete);
                expect(said.includes('alphatex_render'), JSON.stringify(checks)).toBe(complete && report.valid);
                if (!complete) expect(said, JSON.stringify(checks)).toMatch(/Not checked yet: |cover only the text before /);
              }
              seen++;
            }
    expect(seen).toBe(72);
  });

  it('a text that was only read in part is told so even without a known place', () => {
    const checks: ChecksRun = { ...allRan, values: 'before-first-error' };
    expect(lastLine(invalid([error('a')], { checks }))).toBe(
      'Value rules cover only the text before the first syntax error. A check could not run on this score: an error above says which and why. Fix the error above and call alphatex_validate again.',
    );
  });

  it('does not ask for a fix when there is no error, and does not name the next step either', () => {
    const checks: ChecksRun = { ...allRan, wholeScore: 'not-run' };
    expect(lastLine({ ...valid, checks })).toBe('Not checked yet: whole-score rules. A check could not run on this score: an error above says which and why.');
  });
});

describe('the closing sentences', () => {
  it('are the last lines of the text, word for word', () => {
    for (const alphatex of ['3.3.4*4 |', '3.3.4*3 |', ':4 3.3, 4.3 |', ':4 12 14 15', '3.9 |', '\\ts (3 4) 3.3.4*3 | \\track "B" \\ts (4 4) 3.3.4*4 |']) {
      const report = check(alphatex);
      const { coverage, nextStep } = closingOf(report);
      expect(reportText(report).endsWith('\n\n' + coverage + (report.valid ? '\n' : ' ') + nextStep), alphatex).toBe(true);
    }
  });

  it('hold no next step for a score without errors that was not checked in full', () => {
    expect(closingOf({ ...valid, checks: { ...allRan, wholeScore: 'not-run' } })).not.toHaveProperty('nextStep');
  });
});

describe('the size of the text', () => {
  it('stays small for a text that is as hostile as the limits allow', () => {
    const name = 'x'.repeat(30_000);
    const alphatex = '\\track "' + name + '" {instrument "' + name + '"}\n' + ':4 ' + 'H'.repeat(20_000) + ' ' + '3.3, '.repeat(2_000) + '|';
    const report = check(alphatex);
    const said = reportText(report);
    expect(said.length).toBeLessThan(25 * 2_500);
    for (const problem of [...report.errors, ...report.warnings]) {
      expect(problem.message.length).toBeLessThanOrEqual(1_508);
      expect((problem.original ?? '').length).toBeLessThanOrEqual(308);
      expect((problem.excerpt ?? '').length).toBeLessThan(230);
    }
  });
});
