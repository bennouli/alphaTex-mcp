import { describe, expect, it } from 'vitest';
import { check, judge } from '#dist/engine/check/check.js';
import type { Finding } from '#dist/engine/check/problem.js';
import { listProblems } from '#dist/engine/check/report.js';
import { sourceOf } from '#dist/engine/check/source.js';
import { alphaTabId, before, diagnosticProblem, unparsedStage } from '#dist/engine/check/stage.js';
import { parse, type Diagnostic, type Parsed } from '#dist/engine/parse.js';
import { reportText } from '#dist/tools/report-text.js';
import { all, checked, expectShape, find, only, own } from '../support/checked.js';
import { corpus } from '../support/corpus.js';
import { generate, generateChaos } from '../support/gen.js';

const at = (offset: number) => ({ line: 1, col: offset + 1, offset });
const placed = (id: 'no-notes' | 'fret-above-30', offset: number): Finding => ({
  id,
  severity: id === 'no-notes' ? 'error' : 'warning',
  message: 'm',
  position: { start: at(offset), end: at(offset + 1) },
  see: [],
});
const unplaced: Finding = { id: 'checker-failure', severity: 'error', message: 'm', see: [] };
/** A text of one line that is long enough for every offset of these tests. */
const line = '3.3.4 4.3.4 5.3.4 6.3.4 |';
const listing = (findings: readonly Finding[], stringEnds: number[] = []) => listProblems(findings, { source: sourceOf(line), stringEnds: new Set(stringEnds) });

describe('the listed problems', () => {
  it('are errors, then warnings, each in the order of the text, whichever rule found them', () => {
    const report = checked('3.3.4*3 | -1.3.4*4 | :4 31.3 3.3 3.3 3.3 | 3.3.4*5 | :4 99.3 3.3 3.3 3.3 |');
    expect(report.errors.map((problem) => [problem.id, problem.position?.start.offset])).toEqual([
      ['bar-too-short', 0],
      ['fret-negative', 10],
      ['bar-too-long', 43],
    ]);
    expect(report.warnings.map((problem) => [problem.id, problem.position?.start.offset])).toEqual([
      ['fret-above-30', 24],
      ['fret-above-30', 56],
    ]);
  });

  it('a problem without a place comes before every problem with one, also one at the very start of the text', () => {
    const { errors } = listing([placed('no-notes', 1), placed('no-notes', 0), unplaced]);
    expect(errors.map((problem) => problem.position?.start.offset)).toEqual([undefined, 0, 1]);
  });

  it('keeps the order in which the rules found them for problems at the same place', () => {
    const first: Finding = { ...placed('no-notes', 4), message: 'first' };
    const second: Finding = { ...placed('no-notes', 4), message: 'second' };
    expect(listing([first, second]).errors.map((problem) => problem.message)).toEqual(['first', 'second']);
  });

  it('are at most 25: the errors first, and the totals count the rest', () => {
    const many = checked('3.3.4*3 | '.repeat(30) + ':4 31.3 3.3 3.3 3.3 | '.repeat(3));
    expect([many.errors.length, many.warnings.length, many.errorCount, many.warningCount]).toEqual([25, 0, 30, 3]);
    expect(many.errors.map((problem) => problem.where?.bar)).toEqual(Array.from({ length: 25 }, (_, index) => index + 1));
    expect(many.valid).toBe(false);
  });

  it('fill up with warnings what the errors leave of the 25', () => {
    const mixed = checked('3.3.4*3 | '.repeat(20) + ':4 31.3 3.3 3.3 3.3 | '.repeat(10));
    expect([mixed.errors.length, mixed.warnings.length, mixed.errorCount, mixed.warningCount]).toEqual([20, 5, 20, 10]);
  });

  it('a score with more than 25 warnings and no error is still valid', () => {
    const warned = checked(':4 31.3 3.3 3.3 3.3 | '.repeat(26));
    expect([warned.errors.length, warned.warnings.length, warned.errorCount, warned.warningCount]).toEqual([0, 25, 0, 26]);
    expect(warned.valid).toBe(true);
  });

  it('exactly 25 problems are all listed', () => {
    const exact = checked('3.3.4*3 | '.repeat(25));
    expect([exact.errors.length, exact.errorCount]).toEqual([25, 25]);
    const split = listing([...Array.from({ length: 24 }, (_, index) => placed('no-notes', index)), placed('fret-above-30', 0), placed('fret-above-30', 1)]);
    expect([split.errors.length, split.warnings.length, split.errorCount, split.warningCount]).toEqual([24, 1, 24, 2]);
  });

  it('QUIRK: every listed range that ends at a string literal gets the closing quote back', () => {
    // alphaTab ends a string one short. Offsets 5 and 9 stand for two such ends.
    const { errors, warnings } = listing([placed('no-notes', 4), placed('fret-above-30', 8), placed('fret-above-30', 20), unplaced], [5, 9]);
    expect(errors.map((problem) => problem.position?.end)).toEqual([undefined, { line: 1, col: 7, offset: 6 }]);
    expect(warnings.map((problem) => problem.position?.end.offset)).toEqual([10, 21]);
  });

  it('get the source line with the marks under it when they have a place, and nothing when they have none', () => {
    const { errors, warnings } = listing([placed('no-notes', 6), placed('fret-above-30', 12), unplaced], [13]);
    expect(errors.map((problem) => problem.excerpt)).toEqual([undefined, '  1 | ' + line + '\n    |       ^']);
    expect(warnings.map((problem) => problem.excerpt)).toEqual(['  1 | ' + line + '\n    |             ^^']);
    expect(Object.keys(errors[0] ?? {})).toEqual(['id', 'severity', 'message', 'see']);
  });
});

describe('a diagnostic of alphaTab that has no position', () => {
  const alphatex = ':4 3.3 4.3 -1.3 |';
  const unplacedDiagnostic = (source: Diagnostic['source']): Diagnostic => ({
    source,
    code: 202,
    severity: 2,
    message: "Unexpected 'Pipe' token. Expected one of following: Number",
    start: undefined,
    end: undefined,
  });
  const judged = (source: Diagnostic['source']) => {
    const parsed = parse(alphatex);
    const report = judge({ ...parsed, score: null, diagnostics: [unplacedDiagnostic(source), ...parsed.diagnostics] });
    expectShape(report);
    return report;
  };

  it('becomes a problem without position and without excerpt, with our wording, listed before every placed problem', () => {
    const report = judged('semantic');
    expect(report.stage).toBe('semantic-error');
    expect(report.errors[0]).toEqual({
      id: 'AT202',
      severity: 'error',
      message: '"|" is not expected here. Expected: a number.',
      original: "Unexpected 'Pipe' token. Expected one of following: Number",
      see: ['basics'],
    });
    expect(report.errors.map((problem) => [problem.id, problem.position?.start.offset])).toEqual([
      ['AT202', undefined],
      ['fret-negative', 11],
    ]);
  });

  it('is shown in the text without a place and without a source line', () => {
    expect(reportText(judged('semantic')).split('\n').slice(2, 6)).toEqual(['error AT202', '  "|" is not expected here. Expected: a number.', '  see: basics', '']);
  });

  it('as a syntax error it counts as the start of the text: nothing the rules found is kept, and the report says so', () => {
    const report = judged('parser');
    expect(report).toMatchObject({ stage: 'syntax-error', firstSyntaxError: { line: 1, col: 1, offset: 0 }, errorCount: 1 });
    expect(report.errors.map((problem) => problem.id)).toEqual(['AT202']);
    expect(reportText(report)).toContain('Value rules cover only the text before line 1, column 1.');
  });
});

describe("reading alphaTab's diagnostics", () => {
  const diagnostic = (source: Diagnostic['source'], severity: number, offset?: number): Diagnostic => ({
    source,
    code: 208,
    severity,
    message: 'said alphaTab',
    start: offset === undefined ? undefined : at(offset),
    end: offset === undefined ? undefined : at(offset + 2),
  });

  it('the stage: a lexer or parser error is a syntax error, a semantic error alone is semantic, none is an exception', () => {
    expect(unparsedStage([diagnostic('semantic', 2), diagnostic('parser', 2, 7)]).stage).toBe('syntax-error');
    expect(unparsedStage([diagnostic('lexer', 2, 7)]).stage).toBe('syntax-error');
    expect(unparsedStage([diagnostic('semantic', 2), diagnostic('parser', 1), diagnostic('lexer', 0)])).toEqual({ stage: 'semantic-error' });
    expect(unparsedStage([diagnostic('semantic', 1), diagnostic('parser', 1), diagnostic('lexer', 0)])).toEqual({ stage: 'exception' });
    expect(unparsedStage([])).toEqual({ stage: 'exception' });
  });

  it('the first syntax error: the smallest start among the lexer and parser errors, wherever it stands in the list', () => {
    const first = { stage: 'syntax-error', firstSyntaxError: at(12) };
    expect(unparsedStage([diagnostic('parser', 2, 30), diagnostic('lexer', 2, 12), diagnostic('semantic', 2, 3), diagnostic('parser', 1, 5)])).toEqual(first);
    expect(unparsedStage([diagnostic('lexer', 2, 12), diagnostic('parser', 2, 30)])).toEqual(first);
    expect(unparsedStage([diagnostic('parser', 2, 12), diagnostic('lexer', 2, 12), diagnostic('parser', 2, 13)])).toEqual(first);
  });

  it('a syntax error without a place counts as the start of the text', () => {
    expect(unparsedStage([diagnostic('parser', 2, 30), diagnostic('parser', 2)])).toEqual({ stage: 'syntax-error', firstSyntaxError: { line: 1, col: 1, offset: 0 } });
  });

  it("the first syntax error is a place of our own, not alphaTab's object", () => {
    const withMore = { ...diagnostic('parser', 2, 4), start: { ...at(4), extra: true } };
    expect(unparsedStage([withMore])).toEqual({ stage: 'syntax-error', firstSyntaxError: at(4) });
  });

  it('after a syntax error, findings at or after the first error are dropped, and so is one without a place', () => {
    const problems = [placed('no-notes', 11), placed('no-notes', 12), placed('no-notes', 13), unplaced];
    expect(before(12, problems)).toEqual([placed('no-notes', 11)]);
    expect(before(0, problems)).toEqual([]);
    expect(before(Infinity, problems)).toEqual(problems);
  });

  it('an id is AT and the code in at least three digits', () => {
    expect([alphaTabId(0), alphaTabId(6), alphaTabId(42), alphaTabId(208), alphaTabId(1234)]).toEqual(['AT000', 'AT006', 'AT042', 'AT208', 'AT1234']);
    expect(() => alphaTabId(-1)).toThrow('diagnostic code -1');
    expect(() => alphaTabId(1.5)).toThrow('diagnostic code 1.5');
  });

  it('a diagnostic becomes a problem: only severity 2 is an error, and a missing place stays missing', () => {
    expect(diagnosticProblem(diagnostic('semantic', 2, 4))).toEqual({
      id: 'AT208',
      severity: 'error',
      message: 'said alphaTab',
      position: { start: at(4), end: at(6) },
      see: [],
    });
    expect(diagnosticProblem(diagnostic('parser', 1)).severity).toBe('warning');
    expect(diagnosticProblem(diagnostic('parser', 0)).severity).toBe('warning');
    expect(Object.keys(diagnosticProblem(diagnostic('parser', 0)))).toEqual(['id', 'severity', 'message', 'see']);
  });
});

/** What alphaTab made of one text, with the syntax tree of another: a walk that the score cannot confirm. */
function mismatched(scoreText: string, treeText: string): Parsed {
  return { ...parse(scoreText), tree: parse(treeText).tree };
}

describe('fail closed: the syntax tree disagrees with the parsed score', () => {
  const unverified =
    'The checker could not match the text to the bars of the parsed score, so the score cannot be called valid. Time signatures written twice or not applied were not checked, and problems of bar length carry no position. This is a limit of the checker, not a fault of the score.';

  it('reports mapping-unverified as an error, skips the time signature rules, and gives length problems no position', () => {
    const report = judge(mismatched('3.3.4*4 | 3.3.4*3 |', '\\track "A" \\ts (4 4) -1.3.4*4 | \\track "B" \\ts (3 4) 3.3.4*3 |'));
    expectShape(report);
    expect(report).toEqual({
      stage: 'parsed',
      valid: false,
      errors: [
        { id: 'mapping-unverified', severity: 'error', message: unverified, see: [] },
        {
          id: 'bar-too-short',
          severity: 'error',
          // No rest is offered: what stands before the bar in the text is not known.
          message: 'The notes and rests add up to 3/4, but the bar is 4/4. Add 1/4. If this bar is meant as a pickup, write \\ac at its start.',
          where: { track: 1, staff: 1, bar: 2, voice: 1 },
          see: ['durations', '\\ac'],
        },
        expect.objectContaining({ id: 'fret-negative', position: { start: { line: 1, col: 22, offset: 21 }, end: { line: 1, col: 26, offset: 25 } } }),
      ],
      warnings: [],
      errorCount: 3,
      warningCount: 0,
      checks: { values: 'whole-text', signatureConflicts: 'not-run', signatureApplied: 'not-run', barLengths: 'ran', wholeScore: 'ran' },
      summary: { tracks: [''], bars: 2, timeSignatures: [{ fromBar: 1, signature: '4/4' }] },
    });
  });

  it('a score without any other problem is still not valid', () => {
    const report = judge(mismatched('3.3.4*4 | 3.3.4*4 |', '3.3.4*4 | 3.3.4*4 | 3.3.4*4 |'));
    expectShape(report);
    expect(report.errors.map((problem) => problem.id)).toEqual(['mapping-unverified']);
    expect(report.valid).toBe(false);
    expect(report.checks).toEqual({ values: 'whole-text', signatureConflicts: 'not-run', signatureApplied: 'not-run', barLengths: 'ran', wholeScore: 'ran' });
  });

  it('also when only the time signatures disagree: same beats, but the \\ts stands in another bar than alphaTab applied it', () => {
    const report = judge(mismatched('3.3.4*4 | \\ts (3 4) 3.3.4*3 |', '\\ts (3 4) 3.3.4*4 | 3.3.4*3 |'));
    expectShape(report);
    expect(report.errors.map((problem) => problem.id)).toEqual(['mapping-unverified']);
    expect(report.checks.signatureConflicts).toBe('not-run');
  });

  it('the warnings that need a place lose it as well', () => {
    const report = judge(mismatched('\\track "A" 3.3.4*4 | \\ac 3.3.4 | 3.3.4*4 | \\track "B" 3.3.4*4 |', '3.3.4*4 |'));
    expectShape(report);
    expect(report.warnings).toEqual([
      expect.objectContaining({ id: 'pickup-mid-score', where: { bar: 2 } }),
      expect.objectContaining({ id: 'trailing-silence', where: { track: 2 } }),
    ]);
    expect(report.warnings.map((problem) => problem.position)).toEqual([undefined, undefined]);
  });

  it('the same texts unmixed are judged in full, so the mismatch is what the tests above prove', () => {
    expect(own(checked('3.3.4*4 | \\ts (3 4) 3.3.4*3 |').errors)).toEqual([]);
    expect(only(checked('3.3.4*4 | 3.3.4*3 |'), 'bar-too-short').position).toBeDefined();
  });

  it('never fires on the hand-written scores', () => {
    for (const [name, alphatex] of Object.entries(corpus)) {
      const report = checked(alphatex);
      expect(report.stage, name).toBe('parsed');
      expect([...find(report, 'mapping-unverified'), ...find(report, 'checker-failure')], name).toEqual([]);
    }
    expect(Object.keys(corpus).length).toBeGreaterThanOrEqual(12);
  });
});

describe('fail closed: the checker itself fails', () => {
  const failed = (what: string, said: string) =>
    'The checker itself failed while it checked ' + what + ', so the score could not be judged. This is a fault of the checker, not of the score. (' + said + ')';
  const throwing = (target: object, property: string, thrown: unknown): void => {
    Object.defineProperty(target, property, {
      get() {
        throw thrown;
      },
    });
  };

  it('a syntax tree that cannot be read: its rules count as not run, and the rest is judged without positions', () => {
    const report = judge({ ...parse('3.3.4*4 | 3.3.4*3 |'), tree: { bars: [{ metaData: [], beats: null }] } as never });
    expectShape(report);
    expect(report.valid).toBe(false);
    expect(report.errors.map((problem) => [problem.id, problem.position])).toEqual([
      ['checker-failure', undefined],
      ['checker-failure', undefined],
      ['bar-too-short', undefined],
    ]);
    expect(report.errors[0]?.message).toMatch(/^The checker itself failed while it checked tempo, fret, capo, repeat, tuplet and instrument values, so the score could not be judged\./);
    expect(report.errors[1]?.message).toMatch(/^The checker itself failed while it checked which bar of the score each bar of the text belongs to, /);
    expect(report.checks).toEqual({ values: 'not-run', signatureConflicts: 'not-run', signatureApplied: 'not-run', barLengths: 'ran', wholeScore: 'ran' });
  });

  it('no syntax tree at all', () => {
    const report = judge({ ...parse('3.3.4*4 |'), tree: undefined });
    expectShape(report);
    expect(report.errors.map((problem) => problem.message)).toEqual([
      failed('tempo, fret, capo, repeat, tuplet and instrument values', 'alphaTab gave no syntax tree.'),
      failed('which bar of the score each bar of the text belongs to', 'alphaTab gave no syntax tree.'),
    ]);
    expect(report.valid).toBe(false);
    const rejected = judge({ text: '3.3.4*4 |', score: null, tree: undefined, thrown: new Error('gone'), diagnostics: [] });
    expectShape(rejected);
    expect(rejected.stage).toBe('exception');
    expect(rejected.checks).toEqual({ values: 'not-run', signatureConflicts: 'not-run', signatureApplied: 'not-run', barLengths: 'not-run', wholeScore: 'not-run' });
    expect(only(rejected, 'alphatab-exception').message).toBe('alphaTab failed while reading this score and gave no diagnostic. No known cause matches. alphaTab said: gone');
  });

  it('the bar length rules fail: they count as not run, the others still run', () => {
    const parsed = parse('3.3.4*4 | 3.3.4*3 |');
    throwing(parsed.score!.masterBars[1]!, 'isFreeTime', new Error('boom'));
    const report = judge(parsed);
    expectShape(report);
    expect(report.errors).toEqual([{ id: 'checker-failure', severity: 'error', message: failed('bar lengths', 'boom'), see: [] }]);
    expect(report.valid).toBe(false);
    expect(report.checks).toEqual({ values: 'whole-text', signatureConflicts: 'whole-text', signatureApplied: 'ran', barLengths: 'not-run', wholeScore: 'ran' });
  });

  it('the whole-score rules fail, with something thrown that is not an Error', () => {
    const parsed = parse('3.3.4*4 | | 3.3.4*4 |');
    throwing(parsed.score!.tracks[0]!.staves[0]!.bars[1]!, 'simileMark', 'not an error object');
    const report = judge(parsed);
    expectShape(report);
    expect(report.errors.map((problem) => problem.message)).toEqual([failed('the score as a whole', 'not an error object')]);
    expect(report.checks).toEqual({ values: 'whole-text', signatureConflicts: 'whole-text', signatureApplied: 'ran', barLengths: 'ran', wholeScore: 'not-run' });
  });

  it('the comparison of text and score fails: nothing that needs it runs, and no second problem is made of it', () => {
    const parsed = parse('\\track "A" \\ts (4 4) 3.3.4*4 | \\track "B" \\ts (3 4) 3.3.4*3 |');
    throwing(parsed.score!.tracks[0]!.staves[0]!.bars[0]!.voices[0]!.beats[0]!, 'isEmpty', new Error('boom'));
    const report = judge(parsed);
    expectShape(report);
    expect(report.errors.map((problem) => problem.message)).toEqual([
      failed('whether the text matches the parsed score', 'boom'),
      failed('bar lengths', 'boom'),
      failed('the score as a whole', 'boom'),
    ]);
    expect(report.checks).toEqual({ values: 'whole-text', signatureConflicts: 'not-run', signatureApplied: 'not-run', barLengths: 'not-run', wholeScore: 'not-run' });
    expect(report.valid).toBe(false);
  });

  it('reading the text fails altogether: one error, nothing checked, never a valid score', () => {
    const report = check('3.3.4*4 |', () => {
      throw new Error('no importer');
    });
    expectShape(report);
    expect(report).toEqual({
      stage: 'not-read',
      valid: false,
      errors: [{ id: 'checker-failure', severity: 'error', message: failed('this score', 'no importer'), see: [] }],
      warnings: [],
      errorCount: 1,
      warningCount: 0,
      checks: { values: 'not-run', signatureConflicts: 'not-run', signatureApplied: 'not-run', barLengths: 'not-run', wholeScore: 'not-run' },
      summary: null,
    });
  });

  it('a score that cannot even be summarised ends the same way', () => {
    const report = check('3.3.4*4 |', (alphatex) => ({ ...parse(alphatex), score: {} as never }));
    expectShape(report);
    expect(report.stage).toBe('not-read');
    expect(report.valid).toBe(false);
    expect(report.errors.map((problem) => problem.id)).toEqual(['checker-failure']);
  });
});

describe('positions on real scores', () => {
  it('every problem of the checker on the broken hand-written scores has a position, except no-notes', () => {
    const broken = Object.values(corpus).map((alphatex) => alphatex.replace(/\*4/g, '*3').replace(/\.2\b/g, '.4'));
    const problems = broken.flatMap((alphatex) => all(checked(alphatex)).filter((problem) => !problem.id.startsWith('AT')));
    expect(problems.length).toBeGreaterThan(30);
    expect(problems.filter((problem) => problem.id !== 'no-notes' && !problem.position)).toEqual([]);
  });
});

describe('random scores, a short run (the long one is npm run test:oracle)', () => {
  it('every report has the shape of the specification, and the checker never fails or loses its mapping', () => {
    const texts = Array.from({ length: 150 }, (_, index) => index + 1).flatMap((seed) => [generate(seed), generateChaos(seed)]);
    const troubled = texts.filter((alphatex) => {
      const report = checked(alphatex);
      return find(report, 'checker-failure').length + find(report, 'mapping-unverified').length > 0;
    });
    expect(troubled).toEqual([]);
  });
});
