/**
 * The sentences that close a report: which checks did not run in full and why, and what to do next.
 * The text of a report and its structured content both take them from here.
 */
import { andList, barRange, capitalised } from '../engine/check/words.js';
import type { BarSpan, ChecksRun, Closing, Position, Stage, ValidationReport } from '../shapes.js';

/** The checks by the names a model reads, each with what tells that it did not run at all. */
const checkNames: readonly (readonly [name: string, notRun: (checks: ChecksRun) => boolean])[] = [
  ['bar lengths', (checks) => checks.barLengths === 'not-run'],
  ['time signatures', (checks) => checks.signatureApplied === 'not-run' || checks.signatureConflicts === 'not-run'],
  ['whole-score rules', (checks) => checks.wholeScore === 'not-run'],
  ['value rules', (checks) => checks.values === 'not-run'],
];

/** Why checks did not run, by how far alphaTab got. */
const reasons: Readonly<Record<Stage, string>> = {
  'syntax-error': 'alphaTab stops at some syntax errors, so later errors may still be hidden.',
  'semantic-error': 'These checks need the score, and alphaTab builds none while it reports errors of its own.',
  exception: 'These checks need the score, and alphaTab failed before it built one.',
  'not-read': 'The text was not read at all.',
  parsed: 'A check could not run on this score: an error above says which and why.',
};

function before(place: Position | undefined): string {
  return place ? 'line ' + place.line + ', column ' + place.col : 'the first syntax error';
}

/** The checks that did not run at all, those that cover only the text before the first syntax error, and why. */
function missingChecks({ checks, firstSyntaxError, stage }: ValidationReport): string[] {
  const missing = checkNames.filter(([, notRun]) => notRun(checks)).map(([name]) => name);
  const values = checks.values === 'before-first-error' ? ['value rules'] : [];
  // Once the time signatures are named as not checked, their conflicts are not named a second time.
  const conflicts = checks.signatureConflicts === 'before-first-error' && !missing.includes('time signatures') ? ['time signature conflicts'] : [];
  const partial = [...values, ...conflicts];
  const notChecked = missing.length > 0 ? ['Not checked yet: ' + missing.join(', ') + '.'] : [];
  const inPart = partial.length > 0 ? [capitalised(andList(partial)) + ' cover only the text before ' + before(firstSyntaxError) + '.'] : [];
  const said = [...notChecked, ...inPart];
  return said.length > 0 ? [...said, reasons[stage]] : [];
}

/** The bars whose lengths were not checked although the check ran. */
function missingBars(spans: readonly BarSpan[]): string[] {
  if (spans.length === 0) return [];
  const bars = andList(spans.map(({ from, to }) => barRange(from, to)));
  return ['Not checked yet: the lengths of ' + bars + ', because an error above leaves their time signature open.'];
}

/** Never a clean bill while a check did not run in full: the sentences name each such check and say why. */
function coverageOf(report: ValidationReport): string[] {
  const checks = missingChecks(report);
  const bars = missingBars(report.checks.uncheckedBars || []);
  if (checks.length > 0) return [...checks, ...bars];
  return bars.length > 0 ? [...bars, 'All other checks ran.'] : [];
}

/** Whether every error is a fault of the checker, which no change of the score is known to remove. */
function onlyOwnFaults({ errors, errorCount }: ValidationReport): boolean {
  return errors.length === errorCount && errors.every(({ id }) => id === 'mapping-unverified' || id === 'checker-failure');
}

/** The checker only fails alone on a score that alphaTab read, so there is an image to look at. */
const NO_FIX = 'No change of the score is known to remove a fault of the checker. Call alphatex_render to see whether the score looks right.';

function fixOf(report: ValidationReport, where: string): string {
  if (onlyOwnFaults(report)) return NO_FIX;
  return 'Fix the ' + (report.errorCount === 1 ? 'error' : 'errors') + where + ' and call alphatex_validate again.';
}

export function closingOf(report: ValidationReport): Closing {
  const open = coverageOf(report);
  const complete = open.length === 0;
  const coverage = complete ? 'All checks ran.' : open.join(' ');
  if (!report.valid) return { coverage, nextStep: fixOf(report, complete ? '' : ' above') };
  return complete ? { coverage, nextStep: 'Next: call alphatex_render to see the score.' } : { coverage };
}
