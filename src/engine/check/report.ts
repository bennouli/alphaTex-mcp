/** The list of problems as a report shows it: placed, sorted, capped, counted, and each listed one with its final wording and its excerpt. */
import { MAX_LISTED_PROBLEMS } from '../../limits.js';
import type { ErrorProblem, Range, Severity, WarningProblem } from '../../shapes.js';
import { excerpt, withStringEnd } from './positions.js';
import type { Finding } from './problem.js';
import { onOpeningBrackets, reworded } from './rewrite.js';
import type { Source } from './source.js';

export interface Listing {
  /** The listed problems: errors, then warnings, each in the order of the text, at most 25 together. */
  readonly errors: ErrorProblem[];
  readonly warnings: WarningProblem[];
  /** Totals, including the problems that are not listed. */
  readonly errorCount: number;
  readonly warningCount: number;
}

/** What the listing needs to know about the text. */
export interface Context {
  readonly source: Source;
  /** The end offsets of the string literals of the text, which alphaTab reports one short. */
  readonly stringEnds: ReadonlySet<number>;
}

function isError(finding: Finding): finding is Finding<'error'> {
  return finding.severity === 'error';
}

function isWarning(finding: Finding): finding is Finding<'warning'> {
  return finding.severity === 'warning';
}

/** A finding without a place comes first: it concerns the whole score, and the cap must never hide it. */
function startOf(finding: Finding): number {
  return finding.position ? finding.position.start.offset : -1;
}

function inTextOrder(a: Finding, b: Finding): number {
  return startOf(a) - startOf(b);
}

function repaired(finding: Finding, stringEnds: ReadonlySet<number>): Finding {
  return finding.position ? { ...finding, position: withStringEnd(finding.position, stringEnds) } : finding;
}

/** A problem as the report shows it: with a place it has the source line and the marks under it. */
type Listed<Level extends Severity> = Omit<Finding<Level>, 'position'> & ({ position: Range; excerpt: string } | { position?: never; excerpt?: never });

/** Only the listed findings get their wording and their excerpt: there are at most 25 of them, however many the text has. */
function listed<Level extends Severity>(finding: Finding<Level>, source: Source): Listed<Level> {
  const { position, ...rest } = { ...reworded(finding, source), severity: finding.severity };
  return position ? { ...rest, position, excerpt: excerpt(position, source) } : rest;
}

export function listProblems(findings: readonly Finding[], context: Context): Listing {
  const repairedAll = findings.map((finding) => repaired(finding, context.stringEnds));
  const sorted = onOpeningBrackets(repairedAll, context.source).sort(inTextOrder);
  const errors = sorted.filter(isError);
  const warnings = sorted.filter(isWarning);
  const listedErrors = errors.slice(0, MAX_LISTED_PROBLEMS);
  const listedWarnings = warnings.slice(0, MAX_LISTED_PROBLEMS - listedErrors.length);
  return {
    errors: listedErrors.map((finding) => listed(finding, context.source)),
    warnings: listedWarnings.map((finding) => listed(finding, context.source)),
    errorCount: errors.length,
    warningCount: warnings.length,
  };
}
