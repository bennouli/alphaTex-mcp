import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AlphaTabId, Range, ValidationReport, ValidationReportOutput } from '#dist/shapes.js';

const accepts = (schema: { safeParse(value: unknown): { success: boolean } }, value: unknown): boolean =>
  schema.safeParse(value).success;

const checks = {
  values: 'whole-text',
  signatureConflicts: 'whole-text',
  signatureApplied: 'ran',
  barLengths: 'ran',
  wholeScore: 'ran',
};
const summary = { tracks: ['Guitar'], bars: 2, timeSignatures: [{ fromBar: 1, signature: '4/4' }] };
const clean = { stage: 'parsed', valid: true, errors: [], warnings: [], errorCount: 0, warningCount: 0, checks, summary };
const position = { start: { line: 1, col: 1, offset: 0 }, end: { line: 1, col: 4, offset: 3 } };
const excerpt = '  1 | 3.3\n    | ^^^';
const error = { id: 'bar-too-short', severity: 'error', message: 'Too short.', see: ['durations'], position, excerpt };
const warning = { id: 'AT301', severity: 'warning', message: 'Old syntax.', see: [] };
const broken = { ...clean, valid: false, errors: [error], errorCount: 1 };
const unread = { ...broken, stage: 'semantic-error', summary: null };
const syntaxError = { ...unread, stage: 'syntax-error', firstSyntaxError: position.start };

describe('the shape of a report', () => {
  it('accepts a valid score, a score with an error, a warning without a position, and a text that was not read', () => {
    expect(accepts(ValidationReport, clean)).toBe(true);
    expect(accepts(ValidationReport, broken)).toBe(true);
    expect(accepts(ValidationReport, { ...clean, warnings: [warning], warningCount: 1 })).toBe(true);
    expect(accepts(ValidationReport, unread)).toBe(true);
    expect(accepts(ValidationReport, syntaxError)).toBe(true);
  });

  it('accepts lengths that were checked in part, with the bars that were left out', () => {
    expect(accepts(ValidationReport, { ...broken, checks: { ...checks, barLengths: 'in-part', uncheckedBars: [{ from: 1, to: 2 }] } })).toBe(true);
  });

  it('refuses a problem with a place whose excerpt is empty', () => {
    expect(accepts(ValidationReport, { ...broken, errors: [{ ...error, excerpt: '' }] })).toBe(false);
    expect(accepts(ValidationReportOutput, { ...broken, errors: [{ ...error, excerpt: '' }] })).toBe(false);
  });

  it('accepts a problem that carries the message of alphaTab which ours replaced', () => {
    expect(accepts(ValidationReport, { ...broken, errors: [{ ...error, id: 'AT206', original: 'Unexpected end of file. Group not closed.' }] })).toBe(true);
  });

  it.each([
    ['is called valid although it counts an error', { ...broken, valid: true }],
    ['is called not valid although it counts no error', { ...clean, valid: false }],
    ['has a parsed score but no summary', { ...clean, summary: null }],
    ['has no score but is called valid', { ...clean, stage: 'exception', summary: null }],
    ['has no score but a summary', { ...unread, summary }],
    ['lists an error among the warnings', { ...clean, warnings: [error], warningCount: 1 }],
    ['lists a warning among the errors', { ...broken, errors: [warning] }],
    ['lists more errors than it counts', { ...broken, errorCount: 0, valid: true }],
    ['lists more warnings than it counts', { ...clean, warnings: [warning] }],
    ['lists more than 25 problems', { ...broken, errors: Array.from({ length: 26 }, () => error), errorCount: 26 }],
    [
      'lists more than 25 problems, errors and warnings together',
      { ...broken, errors: Array.from({ length: 13 }, () => error), errorCount: 13, warnings: Array.from({ length: 13 }, () => warning), warningCount: 13 },
    ],
    ['has a stage nobody defined', { ...unread, stage: 'rejected' }],
    ['leaves out which checks ran', { ...clean, checks: undefined }],
    ['checked the lengths in part but does not say which bars it left out', { ...clean, checks: { ...checks, barLengths: 'in-part' } }],
    ['checked the lengths in part but names no bar', { ...clean, checks: { ...checks, barLengths: 'in-part', uncheckedBars: [] } }],
    ['names bars it left out although it checked every length', { ...clean, checks: { ...checks, uncheckedBars: [{ from: 1, to: 2 }] } }],
    ['has a check with an unknown state', { ...clean, checks: { ...checks, values: 'ran' } }],
    ['has a problem with an id nobody defined', { ...broken, errors: [{ ...error, id: 'too-many-beats' }] }],
    ['has a problem without a message', { ...broken, errors: [{ ...error, message: '' }] }],
    ['counts a track from zero', { ...broken, errors: [{ ...error, where: { track: 0 } }] }],
    ['has a problem with a position but no excerpt', { ...broken, errors: [{ ...error, excerpt: undefined }] }],
    ['has a problem with an excerpt but no position', { ...broken, errors: [{ ...error, position: undefined }] }],
    ['has a problem with an empty original message', { ...broken, errors: [{ ...error, original: '' }] }],
    ['has a problem with a field nobody defined', { ...broken, errors: [{ ...error, hint: 'x' }] }],
    ['stopped at a syntax error but does not say where', { ...syntaxError, firstSyntaxError: undefined }],
    ['names a first syntax error although it has none', { ...unread, firstSyntaxError: position.start }],
    ['names a first syntax error although the score was parsed', { ...broken, firstSyntaxError: position.start }],
  ])('refuses a report that %s', (_name, report) => {
    expect(accepts(ValidationReport, report)).toBe(false);
  });

  it('accepts 25 listed problems, and a count above the listed ones', () => {
    const many = Array.from({ length: 25 }, () => error);
    expect(accepts(ValidationReport, { ...broken, errors: many, errorCount: 40, warningCount: 3 })).toBe(true);
  });
});

describe('the shape of a report as the tool declares it', () => {
  it('accepts every kind of report, with the summary as null where there is none', () => {
    for (const report of [clean, broken, unread, syntaxError, { ...clean, warnings: [warning], warningCount: 1 }]) {
      expect(accepts(ValidationReportOutput, { ...report, coverage: 'All checks ran.', nextStep: 'Go on.' })).toBe(true);
      expect(accepts(ValidationReportOutput, { ...report, coverage: 'All checks ran.' })).toBe(true);
      expect(accepts(ValidationReportOutput, report)).toBe(false);
    }
  });

  it('is one object at its root, as an MCP output schema must be', () => {
    const schema = z.toJSONSchema(ValidationReportOutput, { io: 'output' });
    expect(schema.type).toBe('object');
    expect(Object.keys(schema.properties ?? {}).sort()).toEqual(['checks', 'coverage', 'errorCount', 'errors', 'firstSyntaxError', 'nextStep', 'stage', 'summary', 'valid', 'warningCount', 'warnings']);
    expect(schema.required).toEqual(expect.arrayContaining(['stage', 'valid', 'summary', 'errors', 'warnings', 'errorCount', 'warningCount', 'checks', 'coverage']));
    expect(schema.required).not.toContain('firstSyntaxError');
  });

  it.each([
    ['a problem with a position but no excerpt', { ...broken, errors: [{ ...error, excerpt: undefined }] }],
    ['a stage nobody defined', { ...unread, stage: 'rejected' }],
    ['no word on which checks ran', { ...clean, checks: undefined }],
    ['no summary field at all', { ...clean, summary: undefined }],
  ])('still refuses %s', (_name, report) => {
    expect(accepts(ValidationReportOutput, { ...report, coverage: 'x', nextStep: 'y' })).toBe(false);
  });
});

describe('the shape of a position', () => {
  it('accepts an empty range and refuses one that ends before it starts', () => {
    expect(accepts(Range, { start: position.start, end: position.start })).toBe(true);
    expect(accepts(Range, { start: position.end, end: position.start })).toBe(false);
  });

  it('refuses a line, a column or an offset below alphaTab\'s first', () => {
    const at = (line: number, col: number, offset: number) => ({ start: { line, col, offset }, end: position.end });
    expect(accepts(Range, at(1, 1, 0))).toBe(true);
    expect(accepts(Range, at(0, 1, 0))).toBe(false);
    expect(accepts(Range, at(1, 0, 0))).toBe(false);
    expect(accepts(Range, at(1, 1, -1))).toBe(false);
  });
});

describe('the id of an alphaTab diagnostic', () => {
  it.each(['AT208', 'AT001', 'AT1000'])('accepts %s', (id) => {
    expect(accepts(AlphaTabId, id)).toBe(true);
  });

  it.each(['AT8', 'AT-208', 'AT20.8', 'at208', 'AT', 'XAT208', 'AT208x'])('refuses %s', (id) => {
    expect(accepts(AlphaTabId, id)).toBe(false);
  });
});
