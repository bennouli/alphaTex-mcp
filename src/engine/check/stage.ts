/** What alphaTab's diagnostics say: how far it got, where the tree stops being reliable, and its problems as ours. */
import type { AlphaTabId, Position } from '../../shapes.js';
import type { Diagnostic } from '../parse.js';
import { copy, rangeOf } from './positions.js';
import type { Finding } from './problem.js';

/**
 * How far alphaTab got with a text that it did not turn into a score. After a syntax error the
 * syntax tree may be wrong from the first such error on, so its place belongs to the stage.
 */
export type Unparsed =
  | { readonly stage: 'syntax-error'; readonly firstSyntaxError: Position }
  | { readonly stage: 'semantic-error' | 'exception' };

/** alphaTab's severity for an error. Hints (0) and warnings (1) never make a score invalid. */
const ERROR = 2;

function isError(diagnostic: Diagnostic): boolean {
  return diagnostic.severity === ERROR;
}

function isSyntaxError(diagnostic: Diagnostic): boolean {
  return isError(diagnostic) && diagnostic.source !== 'semantic';
}

const textStart: Position = { line: 1, col: 1, offset: 0 };

function earlier(a: Position, b: Position): Position {
  return b.offset < a.offset ? b : a;
}

/**
 * The stage of a text without a score. Any lexer or parser error hides all semantic errors. The
 * first syntax error is the one with the smallest start; one without a place counts as the start of the text.
 */
export function unparsedStage(diagnostics: readonly Diagnostic[]): Unparsed {
  const starts = diagnostics.filter(isSyntaxError).map((diagnostic) => diagnostic.start || textStart);
  const [first] = starts;
  if (first) return { stage: 'syntax-error', firstSyntaxError: copy(starts.reduce(earlier, first)) };
  return { stage: diagnostics.some(isError) ? 'semantic-error' : 'exception' };
}

/** The findings that lie before an offset of the text. One without a place cannot be shown to. */
export function before(limit: number, problems: readonly Finding[]): Finding[] {
  return problems.filter((problem) => limit === Infinity || (problem.position !== undefined && problem.position.start.offset < limit));
}

function isAlphaTabId(id: string): id is AlphaTabId {
  return /^AT\d{3,}$/.test(id);
}

/** alphaTab's code as an id: 208 is AT208, 6 is AT006. */
export function alphaTabId(code: number): AlphaTabId {
  const id = 'AT' + String(code).padStart(3, '0');
  if (!isAlphaTabId(id)) throw new Error('alphaTab reported the diagnostic code ' + code + ', which is not a whole number of zero or more.');
  return id;
}

/** A diagnostic as a finding. A hint becomes a warning. The message is still alphaTab's own. */
export function diagnosticProblem(diagnostic: Diagnostic): Finding {
  const position = rangeOf(diagnostic);
  return {
    id: alphaTabId(diagnostic.code),
    severity: isError(diagnostic) ? 'error' : 'warning',
    message: diagnostic.message,
    ...(position && { position }),
    see: [],
  };
}
