import { expect } from 'vitest';
import { check } from '#dist/engine/check/check.js';
import { ValidationReport, type Problem, type Stage } from '#dist/shapes.js';

/** What a test expects of a report. alphaTab's own warnings are compared separately, where they matter. */
export interface Expected {
  readonly errors?: readonly string[];
  readonly warnings?: readonly string[];
  readonly atErrors?: readonly string[];
  readonly stage?: Stage;
}

function isOwn(problem: Problem): boolean {
  return !problem.id.startsWith('AT');
}

/** The ids of our own problems in a list, sorted. */
export function own(problems: readonly Problem[]): string[] {
  return problems.filter(isOwn).map((problem) => problem.id).sort();
}

/** The ids of alphaTab's diagnostics in a list, sorted. */
export function codes(problems: readonly Problem[]): string[] {
  return problems.filter((problem) => !isOwn(problem)).map((problem) => problem.id).sort();
}

/** Holds a report against the schema of the specification. A field the schema does not know fails too. */
export function expectShape(report: ValidationReport): void {
  expect(ValidationReport.parse(report), 'the report does not have the shape of the specification').toEqual(report);
}

/** Runs the checker and holds its report against the schema of the specification. */
export function checked(alphatex: string): ValidationReport {
  const report = check(alphatex);
  expectShape(report);
  return report;
}

export function all(report: ValidationReport): Problem[] {
  return [...report.errors, ...report.warnings];
}

export function find(report: ValidationReport, id: string): Problem[] {
  return all(report).filter((problem) => problem.id === id);
}

/** The one problem with this id. Fails when there is none, or more than one. */
export function only(report: ValidationReport, id: string): Problem {
  const found = find(report, id);
  expect(found.map((problem) => problem.message), 'problems with the id ' + id).toHaveLength(1);
  return found[0] as Problem;
}

/** The text a problem points at. Positions count code points, so the text is cut by code points. */
export function textAt(alphatex: string, problem: Problem): string {
  const { position } = problem;
  if (!position) throw new Error(problem.id + ' has no position: ' + problem.message);
  return [...alphatex].slice(position.start.offset, position.end.offset).join('');
}

/** Asserts the exact set of our own errors and warnings, alphaTab's errors, the stage and the verdict. */
export function expectCheck(alphatex: string, expected: Expected = {}): ValidationReport {
  const { errors = [], warnings = [], atErrors = [], stage = 'parsed' } = expected;
  const report = checked(alphatex);
  const listing = all(report).map((problem) => '  ' + problem.severity + ' ' + problem.id + ': ' + problem.message);
  expect(
    { errors: own(report.errors), warnings: own(report.warnings), atErrors: codes(report.errors), stage: report.stage },
    [JSON.stringify(alphatex), ...listing].join('\n'),
  ).toEqual({ errors: [...errors].sort(), warnings: [...warnings].sort(), atErrors: [...atErrors].sort(), stage });
  expect(report.valid).toBe(errors.length + atErrors.length === 0);
  return report;
}
