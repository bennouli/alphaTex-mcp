/** The checker: one alphaTex text in, one report out. It never throws and never calls a score valid that it could not judge. */
import type * as alphaTab from '@coderline/alphatab';
import type { BarSpan, ChecksRun, ParsedReport, ScoreCoverage, TextCoverage, UnparsedReport, ValidationReport } from '../../shapes.js';
import { parse, type Parsed } from '../parse.js';
import { exceptionProblem } from './exception-cause.js';
import { runsOf } from './group.js';
import { lengthProblems } from './length-rules.js';
import { stringEnds } from './positions.js';
import { problem, type Finding } from './problem.js';
import { listProblems, type Context } from './report.js';
import { scoreProblems } from './score-rules.js';
import { signatureConflicts, signaturesNotApplied, writtenSignatures, type Conflicts } from './signature-rules.js';
import { sourceOf, type Source } from './source.js';
import { before, diagnosticProblem, unparsedStage } from './stage.js';
import { summaryOf } from './summary.js';
import type { ScoreNode } from './tree.js';
import { valueProblems } from './value-rules.js';
import { walkMatchesScore } from './verify-walk.js';
import { emptyWalk, walkTree, type Walk } from './walk.js';

type Score = alphaTab.model.Score;

const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);

/** What each group of rules found. A group that did not run is undefined, which is not the same as finding nothing. */
interface Findings {
  readonly values: readonly Finding[] | undefined;
  readonly conflicts: readonly Finding[] | undefined;
  readonly applied: readonly Finding[] | undefined;
  readonly lengths: readonly Finding[] | undefined;
  /** The bars that the rules about lengths left out, by bar number from 0. */
  readonly uncheckedBars: ReadonlySet<number>;
  readonly whole: readonly Finding[] | undefined;
}

/** Runs one piece of the checker. When it throws, that is recorded as a problem and the piece counts as not run. */
function attempt<Result>(failures: Finding[], what: string, work: () => Result): Result | undefined {
  try {
    return work();
  } catch (error) {
    failures.push(checkerFailure(what, error));
    return undefined;
  }
}

function checkerFailure(what: string, error: unknown): Finding {
  const said = error instanceof Error ? error.message : String(error);
  return problem(
    'checker-failure',
    'The checker itself failed while it checked ' + what + ', so the score could not be judged. This is a fault of the checker, not of the score. (' + said + ')',
  );
}

function mappingUnverified(): Finding {
  return problem(
    'mapping-unverified',
    'The checker could not match the text to the bars of the parsed score, so the score cannot be called valid. Time signatures written twice or not applied were not checked, and problems of bar length carry no position. This is a limit of the checker, not a fault of the score.',
  );
}

function byteOrderMark(): Finding {
  return problem(
    'byte-order-mark',
    'The text starts with a byte order mark (U+FEFF), an invisible character before the first visible one. alphaTab cannot read a score that starts with it, so nothing was checked. Send the text again without that character.',
    { position: { start: { line: 1, col: 1, offset: 0 }, end: { line: 1, col: 2, offset: 1 } } },
  );
}

/** What the listing needs to know about a text. The tree may be missing: then no string end is known. */
function contextOf(text: string, tree: unknown): Context {
  return { source: sourceOf(text), stringEnds: stringEnds(tree) };
}

function treeOf(parsed: Parsed): ScoreNode {
  if (!parsed.tree) throw new Error('alphaTab gave no syntax tree.');
  return parsed.tree;
}

function textCoverage(found: unknown, coverage: TextCoverage): TextCoverage {
  return found ? coverage : 'not-run';
}

function scoreCoverage(found: unknown): ScoreCoverage {
  return found ? 'ran' : 'not-run';
}

const NO_BARS: ReadonlySet<number> = new Set();

/** The bars as the report names them: in runs, counted from 1. */
function spansOf(bars: ReadonlySet<number>): BarSpan[] {
  const inOrder = [...bars].sort((one, other) => one - other);
  return runsOf(inOrder, (bar) => bar).map((run) => ({ from: run[0] + 1, to: run[0] + run.length }));
}

function lengthCoverage({ lengths, uncheckedBars }: Findings): Pick<ChecksRun, 'barLengths' | 'uncheckedBars'> {
  if (!lengths || uncheckedBars.size === 0) return { barLengths: scoreCoverage(lengths) };
  return { barLengths: 'in-part', uncheckedBars: spansOf(uncheckedBars) };
}

function checksOf(findings: Findings, coverage: TextCoverage): ChecksRun {
  return {
    values: textCoverage(findings.values, coverage),
    signatureConflicts: textCoverage(findings.conflicts, coverage),
    signatureApplied: scoreCoverage(findings.applied),
    ...lengthCoverage(findings),
    wholeScore: scoreCoverage(findings.whole),
  };
}

function found(findings: Findings): Finding[] {
  return [findings.values, findings.conflicts, findings.applied, findings.lengths, findings.whole].flatMap((group) => group || []);
}

/** The rules that read the syntax tree alone. */
function readTree(parsed: Parsed, source: Source, failures: Finding[]): { values: Finding[] | undefined; walk: Walk | undefined } {
  return {
    values: attempt(failures, 'tempo, fret, capo, repeat, tuplet and instrument values', () => valueProblems(treeOf(parsed), source)),
    walk: attempt(failures, 'which bar of the score each bar of the text belongs to', () => walkTree(treeOf(parsed))),
  };
}

function conflictsOf(walk: Walk | undefined, failures: Finding[]): Conflicts | undefined {
  return walk && attempt(failures, 'time signatures written twice', () => signatureConflicts(writtenSignatures(walk)));
}

/**
 * The walk, when the parsed score confirms it. It mirrors private bookkeeping of alphaTab, so a walk
 * that the score does not confirm is not used: the checker fails closed.
 */
function confirmedWalk(walk: Walk | undefined, score: Score, failures: Finding[]): Walk | undefined {
  const confirmed = walk && attempt(failures, 'whether the text matches the parsed score', () => walkMatchesScore(walk, score));
  if (confirmed === false) failures.push(mappingUnverified());
  return confirmed ? walk : undefined;
}

function judgeParsed(parsed: Parsed, score: Score): ParsedReport {
  const failures: Finding[] = [];
  const context = contextOf(parsed.text, parsed.tree);
  const { values, walk } = readTree(parsed, context.source, failures);
  const confirmed = confirmedWalk(walk, score, failures);
  const conflicts = conflictsOf(confirmed, failures);
  const places = confirmed || emptyWalk();
  const applied = conflicts && attempt(failures, 'time signatures that are not applied', () => signaturesNotApplied(conflicts, score.masterBars, places.bars));
  const uncheckedBars = applied ? applied.unchecked : NO_BARS;
  const findings: Findings = {
    values,
    conflicts: conflicts && conflicts.problems,
    applied: applied && applied.problems,
    lengths: attempt(failures, 'bar lengths', () => lengthProblems(score, places, uncheckedBars)),
    uncheckedBars,
    whole: attempt(failures, 'the score as a whole', () => scoreProblems(score, places)),
  };
  const problems = [...failures, ...parsed.diagnostics.map(diagnosticProblem), ...found(findings)];
  const listing = listProblems(problems, context);
  return { stage: 'parsed', valid: listing.errorCount === 0, ...listing, checks: checksOf(findings, 'whole-text'), summary: summaryOf(score) };
}

function judgeUnparsed(parsed: Parsed): UnparsedReport {
  const failures: Finding[] = [];
  const context = contextOf(parsed.text, parsed.tree);
  const reached = unparsedStage(parsed.diagnostics);
  const { values, walk } = readTree(parsed, context.source, failures);
  const conflicts = conflictsOf(walk, failures);
  // After a syntax error the tree may be wrong from the first error on, so what the rules found there is dropped.
  const limit = reached.stage === 'syntax-error' ? reached.firstSyntaxError.offset : Infinity;
  const findings: Findings = {
    values: values && before(limit, values),
    conflicts: conflicts && before(limit, conflicts.problems),
    applied: undefined,
    lengths: undefined,
    uncheckedBars: NO_BARS,
    whole: undefined,
  };
  const exception = reached.stage === 'exception' ? [exceptionProblem(parsed.thrown, parsed.tree, context.source)] : [];
  const problems = [...failures, ...parsed.diagnostics.map(diagnosticProblem), ...exception, ...found(findings)];
  const coverage = reached.stage === 'syntax-error' ? 'before-first-error' : 'whole-text';
  const listing = listProblems(problems, context);
  return { ...reached, valid: false, ...listing, checks: checksOf(findings, coverage), summary: null };
}

/** A text with its report. Only a parsed text has a score, and only that score can be drawn. */
export type Checked =
  | { readonly report: ParsedReport; readonly score: Score; readonly tree: unknown }
  | { readonly report: UnparsedReport; readonly score: null };

function judged(parsed: Parsed): Checked {
  if (!parsed.score) return { report: judgeUnparsed(parsed), score: null };
  return { report: judgeParsed(parsed, parsed.score), score: parsed.score, tree: parsed.tree };
}

/** The report for what alphaTab made of a text. Pure: the same input gives the same report. */
export function judge(parsed: Parsed): ValidationReport {
  return judged(parsed).report;
}

/** The report for a text that was not read at all. */
function notRead(alphatex: string, reason: Finding): UnparsedReport {
  const nothing: Findings = { values: undefined, conflicts: undefined, applied: undefined, lengths: undefined, uncheckedBars: NO_BARS, whole: undefined };
  const listing = listProblems([reason], contextOf(alphatex, undefined));
  return { stage: 'not-read', valid: false, ...listing, checks: checksOf(nothing, 'whole-text'), summary: null };
}

/**
 * Checks one alphaTex text and keeps the score that alphaTab made of it, for the renderer.
 * @param read Reads the text with alphaTab. Tests pass their own, to prove what happens when it fails.
 */
export function checkScore(alphatex: string, read: (alphatex: string) => Parsed = parse): Checked {
  // alphaTab reads the mark as part of the first note and answers with misleading errors, so it is not run.
  if (alphatex.startsWith(BYTE_ORDER_MARK)) return { report: notRead(alphatex, byteOrderMark()), score: null };
  try {
    return judged(read(alphatex));
  } catch (error) {
    return { report: notRead(alphatex, checkerFailure('this score', error)), score: null };
  }
}

/** Checks one alphaTex text. */
export function check(alphatex: string, read: (alphatex: string) => Parsed = parse): ValidationReport {
  return checkScore(alphatex, read).report;
}
